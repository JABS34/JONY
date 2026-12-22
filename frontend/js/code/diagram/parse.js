// De una lista de pasos a un diagrama de flujo, sin IA. Funcion pura.
//   Pedir datos
//   ¿Son validos? si: Guardar; no: Mostrar error
//   Mostrar mensaje
// Una rama que nombra un paso que ya existe vuelve a ese paso (bucle). «fin» termina el proceso.
import { normalize } from '../../core/text.js';

const MAX_NODES = 24;
const LABEL = 80;
export class DiagramError extends Error { constructor(m) { super(m); this.name = 'DiagramError'; } }

const isEnd = (t) => /^(?:fin|final|termina|terminar|fin del proceso|salir)$/.test(normalize(t));
const isStart = (t) => /^(?:inicio|empezar|comienzo|inicio del proceso)$/.test(normalize(t));
const isIo = (t) => /^(?:leer|lee|pedir|pide|ingresar|ingresa|mostrar|muestra|imprimir|imprime|escribir|recibir|recibe|enviar|envia|solicitar|solicita)\b/.test(normalize(t));
const clean = (t) => {
  const s = t.replace(/^\s*(?:\d+[.)]|[-•*])\s+/, '').replace(/\s+/g, ' ').replace(/[.;,]+$/, '').trim();
  return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, LABEL);
};

// "¿Edad mayor a 18? sí: Entrar; no: Rechazar"
const BRANCH = /\b(s[ií]|no)\s*(?:[:=]|->|→)\s*([^;\n]*?)(?=\s*(?:;|,?\s*\b(?:s[ií]|no)\s*(?:[:=]|->|→)|$))/gi;

function splitSteps(text) {
  const raw = String(text).replace(/\r\n?/g, '\n').trim();
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  // Una sola linea (dictada): se separa por flechas, comas o conectores, sin partir las ramas de una decision.
  if (/\b(?:s[ií]|no)\s*[:=]/i.test(raw)) return raw.split(/\s*(?:->|→)\s*|\.\s+/).filter(Boolean);
  return raw.split(/\s*(?:->|→|;)\s*|,\s*(?:y\s+)?(?:luego|despu[eé]s|finalmente|por [uú]ltimo|entonces)?\s*|\.\s+|\s+(?:y\s+)?(?:luego|despu[eé]s|finalmente|por [uú]ltimo)\s+/i).filter((s) => s && s.trim());
}

export function parseSteps(text, title = 'Diagrama de flujo') {
  const steps = splitSteps(text);
  if (steps.length < 2) throw new DiagramError('Necesito al menos dos pasos. Escribe uno por línea o sepáralos con comas.');

  const nodes = [];
  const edges = [];
  const add = (type, label) => {
    if (nodes.length >= MAX_NODES) throw new DiagramError('Son demasiados pasos: el máximo es ' + MAX_NODES + '. Divide el proceso en dos diagramas.');
    const node = { id: 'n' + (nodes.length + 1), type, text: label };
    nodes.push(node);
    return node;
  };
  const link = (from, to, label = '') => {
    const same = edges.find((e) => e.from === from.id && e.to === to.id);
    if (same) { if (label && same.label && same.label !== label) same.label += ' / ' + label; return; }
    edges.push({ from: from.id, to: to.id, label });
  };

  // Primera pasada: los pasos principales, para que una rama pueda apuntar a uno que esta mas abajo.
  const main = [add('start', 'Inicio')];
  const branches = new Map();
  for (const line of steps) {
    if (isStart(clean(line)) || isEnd(clean(line))) continue;
    const found = [...line.matchAll(BRANCH)].filter((m) => m[2].trim());
    const question = found.length ? line.slice(0, found[0].index) : line;
    const label = clean(question);
    if (!label) continue;
    const decision = found.length > 0 || /\?$/.test(label);
    const node = add(decision ? 'decision' : isIo(label) ? 'io' : 'process', label);
    main.push(node);
    if (decision) branches.set(node, found.map((m) => ({ yes: /^s/i.test(m[1]), target: clean(m[2]) })));
  }
  if (main.length < 3) throw new DiagramError('Necesito al menos dos pasos. Escribe uno por línea o sepáralos con comas.');
  const end = add('end', 'Fin');
  main.push(end);

  const lookup = new Map(main.map((n) => [normalize(n.text), n]));
  main.forEach((node, i) => {
    if (node === end) return;
    const next = main[i + 1];
    if (node.type !== 'decision') { link(node, next); return; }
    const outs = branches.get(node);
    for (const yes of [true, false]) {
      const label = yes ? 'Sí' : 'No';
      const b = outs.find((o) => o.yes === yes);
      if (!b) link(node, yes || outs.length ? next : end, label); // sin ramas escritas: "no" termina el proceso
      else if (isEnd(b.target)) link(node, end, label);
      else if (lookup.has(normalize(b.target)) && lookup.get(normalize(b.target)) !== node) link(node, lookup.get(normalize(b.target)), label);
      else {
        const side = add(isIo(b.target) ? 'io' : 'process', b.target);
        link(node, side, label);
        link(side, next);
      }
    }
  });
  // Un paso al que ya nada llega (todas las ramas lo saltan) se une al anterior para no dejarlo suelto.
  main.forEach((node, i) => { if (i && !edges.some((e) => e.to === node.id)) link(main[i - 1], node); });
  return { title: String(title).slice(0, 100), nodes, edges };
}
