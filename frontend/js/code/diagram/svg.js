// Dibuja el diagrama como SVG (solo atributos, sin estilos en linea) y lo exporta a SVG o PNG.
const NS = 'http://www.w3.org/2000/svg';
const COLORS = {
  start: ['#d9f7ec', '#0d7a55'], end: ['#fde3e6', '#b3303f'], process: ['#e2f3fb', '#1b6f92'], decision: ['#fff1d6', '#9a6200'], io: ['#ece6fb', '#5b3fa8'],
};
const MAX_PIXELS = 8000;

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, typeof v === 'number' ? String(Math.round(v * 10) / 10) : v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function shape(n) {
  const [fill, stroke] = COLORS[n.type];
  const l = n.x - n.w / 2; const r = n.x + n.w / 2; const t = n.y - n.h / 2; const b = n.y + n.h / 2;
  const style = { fill, stroke, 'stroke-width': 1.8 };
  if (n.type === 'decision') return svg('polygon', { ...style, points: [[n.x, t], [r, n.y], [n.x, b], [l, n.y]].map((p) => p.join(',')).join(' ') });
  if (n.type === 'io') return svg('polygon', { ...style, points: [[l + 14, t], [r, t], [r - 14, b], [l, b]].map((p) => p.join(',')).join(' ') });
  return svg('rect', { ...style, x: l, y: t, width: n.w, height: n.h, rx: n.type === 'process' ? 6 : n.h / 2 });
}

export function draw(plan) {
  const root = svg('svg', { xmlns: NS, viewBox: '0 0 ' + Math.ceil(plan.width) + ' ' + Math.ceil(plan.height), width: Math.ceil(plan.width), height: Math.ceil(plan.height), role: 'img', 'aria-label': plan.title + ': ' + plan.nodes.map((n) => n.text).join(', '), 'font-family': 'Segoe UI, Arial, sans-serif' });
  const defs = svg('defs');
  const marker = svg('marker', { id: 'jony-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse' });
  marker.append(svg('path', { d: 'M0 0 10 5 0 10z', fill: '#34495a' }));
  defs.append(marker);
  root.append(defs, svg('rect', { width: '100%', height: '100%', fill: '#ffffff' }));
  for (const e of plan.edges) root.append(svg('polyline', { points: e.points.map((p) => p.map((v) => Math.round(v * 10) / 10).join(',')).join(' '), fill: 'none', stroke: '#34495a', 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'marker-end': 'url(#jony-arrow)' }));
  for (const n of plan.nodes) {
    root.append(shape(n));
    const step = plan.fontSize + 5;
    n.lines.forEach((line, i) => root.append(svg('text', { x: n.x, y: n.y + (i - (n.lines.length - 1) / 2) * step + plan.fontSize * 0.35, 'text-anchor': 'middle', 'font-size': plan.fontSize, fill: '#10222e' }, line)));
  }
  for (const e of plan.edges) if (e.label) root.append(svg('text', { x: e.at[0], y: e.at[1], 'text-anchor': 'middle', 'font-size': 13, 'font-weight': '600', fill: '#34495a', stroke: '#ffffff', 'stroke-width': 4, 'paint-order': 'stroke' }, e.label));
  return root;
}

export const toSvgText = (node) => '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(node);

export async function toPng(node, scale = 2) {
  const w = Number(node.getAttribute('width'));
  const h = Number(node.getAttribute('height'));
  const k = Math.min(scale, MAX_PIXELS / Math.max(w, h));
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('No pude convertir el diagrama en imagen.'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(toSvgText(node));
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede crear imágenes.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No pude crear la imagen.'))), 'image/png'));
}
