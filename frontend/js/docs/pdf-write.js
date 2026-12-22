// Crea un PDF (A4, Times) sin librerias: portada, titulos, texto justificado, listas, referencias y numeros de pagina.
import { WIDTHS } from './pdf-metrics.js';
import { FORMATS, coverLines } from './model.js';

const PAGE = { w: 595.28, h: 841.89, margin: 72 };
const TEXT_W = PAGE.w - PAGE.margin * 2;
const FONT = { regular: 'F1', bold: 'F2', italic: 'F3' };

const CP1252 = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
// Simbolos que Times no trae en esta codificacion: se escriben con su equivalente legible.
const ASCII = { '→': '->', '←': '<-', '⇒': '=>', '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~', '−': '-', '‐': '-', '‑': '-', '√': 'raíz ', 'π': 'pi', 'μ': 'µ', 'σ': 'sigma', 'Σ': 'Sumatoria ', '∞': 'infinito', '\u2009': ' ', '\u202f': ' ' };

// Texto -> codigos WinAnsi. Lo que no existe (emojis, otros alfabetos) queda como "?".
export function encode(text) {
  const out = [];
  let lost = 0;
  for (const ch of String(text).normalize('NFC')) {
    for (const c of ASCII[ch] || ch) {
      const code = c.codePointAt(0);
      if ((code >= 32 && code < 127) || (code >= 160 && code < 256)) out.push(code);
      else if (CP1252[c]) out.push(CP1252[c]);
      else if (code === 9 || code === 10) out.push(32);
      else if (code >= 0xfe00 && code <= 0xfe0f) continue; // variante de emoji: invisible
      else { out.push(63); lost += 1; }
    }
  }
  out.lost = lost;
  return out;
}

const width = (codes, font, size) => codes.reduce((t, c) => t + (WIDTHS[font][c - 32] || 0), 0) * size / 1000;
const literal = (codes) => '(' + codes.map((c) => (c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0'))).join('') + ')';
const n2 = (n) => String(Math.round(n * 100) / 100);

// Parte en lineas que caben. Una palabra mas ancha que la linea (una URL) se corta.
export function wrap(text, font, size, maxWidth, firstIndent = 0) {
  const words = [];
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    let codes = encode(w);
    const max = maxWidth - Math.max(0, firstIndent);
    while (width(codes, font, size) > max) {
      let k = 1;
      while (k < codes.length && width(codes.slice(0, k + 1), font, size) <= max) k++;
      const slash = codes.lastIndexOf(47, k - 1) + 1; // las direcciones web se cortan despues de una barra
      if (slash > k / 2) k = slash;
      words.push(codes.slice(0, k));
      codes = codes.slice(k);
    }
    words.push(codes);
  }
  const space = width([32], font, size);
  const lines = [];
  let line = []; let used = 0;
  for (const w of words) {
    const ww = width(w, font, size);
    const max = maxWidth - (lines.length ? 0 : firstIndent);
    if (line.length && used + space + ww > max) { lines.push({ words: line, width: used }); line = []; used = 0; }
    used += (line.length ? space : 0) + ww;
    line.push(w);
  }
  if (line.length) lines.push({ words: line, width: used });
  return lines;
}

const roman = (n) => { let out = ''; for (const [v, s] of [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { out += s; n -= v; } return out; };

export function buildPdf(doc) {
  const f = FORMATS[doc.format] || FORMATS.simple;
  const pages = [];
  let ops = null; let y = 0;
  const newPage = (cover = false) => { ops = []; pages.push({ ops, cover }); y = PAGE.h - PAGE.margin; };
  const drawLine = (line, { x, font, size, justifyTo = 0 }) => {
    const codes = line.words.flatMap((w, i) => (i ? [32, ...w] : w));
    const gaps = line.words.length - 1;
    const extra = justifyTo && gaps ? (justifyTo - line.width) / gaps : 0;
    ops.push('BT /' + FONT[font] + ' ' + size + ' Tf ' + n2(x) + ' ' + n2(y) + ' Td ' + String(Math.round(extra * 1000) / 1000) + ' Tw ' + literal(codes) + ' Tj ET');
  };
  // left: sangria de todas las lineas; first: extra de la primera (negativa = francesa)
  const paragraph = (text, { font = 'regular', size = f.size, line = f.line, left = 0, first = 0, before = 0, after = 0, align = 'left', bullet = false, keep = 1 }) => {
    const lines = wrap(text, font, size, TEXT_W - left, first);
    const step = size * 1.15 * line;
    if (y !== PAGE.h - PAGE.margin) y -= before;
    lines.forEach((l, i) => {
      const need = i === 0 ? step * Math.min(keep, lines.length + keep - 1) : step;
      if (y - need < PAGE.margin) newPage();
      y -= step;
      const indent = left + (i === 0 ? first : 0);
      const room = TEXT_W - indent;
      const x = PAGE.margin + (align === 'center' ? (TEXT_W - l.width) / 2 : indent);
      if (bullet && i === 0) ops.push('BT /F1 ' + size + ' Tf ' + n2(PAGE.margin + left - 14) + ' ' + n2(y) + ' Td 0 Tw (\\225) Tj ET');
      drawLine(l, { x, font, size, justifyTo: align === 'justify' && i < lines.length - 1 ? room : 0 });
    });
    y -= after;
  };

  if (doc.format === 'uleam') {
    newPage(true);
    y -= 40;
    for (const l of coverLines({ ...doc.cover, title: doc.title })) {
      if (l.gap) y -= 70;
      else paragraph(l.text, { font: l.bold ? 'bold' : 'regular', size: l.size, line: 1.5, align: 'center' });
    }
  }
  newPage();
  if (doc.format !== 'uleam' && doc.title) paragraph(doc.title, { font: 'bold', size: 16, align: 'center', after: 12 });
  const body = f.justify ? 'justify' : 'left';
  for (const b of doc.blocks) {
    if (b.type === 'h1') paragraph(b.text, { font: 'bold', size: 14, before: 12, after: 6, keep: 3 });
    else if (b.type === 'h2') paragraph(b.text, { font: 'bold', before: 8, after: 4, keep: 3 });
    else if (b.type === 'bullet') paragraph(b.text, { left: 36, bullet: true, align: body });
    else if (b.type === 'ref') paragraph(b.text, { left: 36, first: -36, line: 2 });
    else paragraph(b.text, { first: f.indent, align: body, after: f.after });
  }

  let coverNo = 0; let bodyNo = 0;
  for (const p of pages) {
    const codes = encode(p.cover ? roman(++coverNo) : String(++bodyNo));
    p.ops.push('BT /F1 11 Tf ' + n2((PAGE.w - width(codes, 'regular', 11)) / 2) + ' 36 Td 0 Tw ' + literal(codes) + ' Tj ET');
  }

  // Armado del archivo: 1 catalogo, 2 paginas, 3-5 fuentes, 6 informacion, y luego pagina + contenido.
  const info = [...String(doc.title || 'Documento')].map((c) => [...Array(c.length)].map((_, i) => c.charCodeAt(i).toString(16).padStart(4, '0')).join('')).join('');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (es-EC) >>',
    '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((_, i) => 7 + i * 2 + ' 0 R').join(' ') + '] >>',
    ...['Times-Roman', 'Times-Bold', 'Times-Italic'].map((name) => '<< /Type /Font /Subtype /Type1 /BaseFont /' + name + ' /Encoding /WinAnsiEncoding >>'),
    '<< /Title <FEFF' + info + '> /Creator (JONY) >>',
  ];
  pages.forEach((p, i) => {
    const stream = p.ops.join('\n');
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE.w + ' ' + PAGE.h + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + (8 + i * 2) + ' 0 R >>');
    objects.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
  });
  let out = '%PDF-1.4\n';
  const offsets = objects.map((o, i) => { const at = out.length; out += i + 1 + ' 0 obj\n' + o + '\nendobj\n'; return at; });
  const xref = out.length;
  out += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n' + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  const bytes = new Uint8Array(out.length); // todo es ASCII: un caracter, un byte
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i);
  const lost = [doc.title || '', ...doc.blocks.map((b) => b.text)].reduce((t, s) => t + encode(s).lost, 0);
  return { bytes, pages: pages.length, lost };
}
