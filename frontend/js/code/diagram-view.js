// Pestana "Diagramas": de pasos escritos (sin IA) o de una descripcion (con IA) a un diagrama descargable.
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { logError } from '../core/registry.js';
import { download } from '../core/download.js';
import { button, errorText } from '../study/ui.js';
import * as docsApi from '../docs/api.js';
import { safeFileName } from '../docs/model.js';
import { DiagramError, parseSteps } from './diagram/parse.js';
import { layout } from './diagram/layout.js';
import { draw, toPng, toSvgText } from './diagram/svg.js';

const EXAMPLE = 'Pedir usuario y contraseña\n¿Son correctos? sí: Abrir el sistema; no: Mostrar error\nRegistrar el acceso';
const s = { text: '', title: '', busy: false, error: '', svg: null };
const changed = () => bus.emit('code-changed');

function show(graph) {
  s.svg = draw(layout(graph));
  s.title = graph.title;
  s.error = '';
}

function fail(err, called) {
  s.error = errorText(err);
  if (!(err instanceof DiagramError) && err.name !== 'ApiError') logError('code/diagram-view.js', s.error);
  changed();
  return say(s.error, { called });
}

export function drawLocal(called = false) {
  try {
    show(parseSteps(s.text));
  } catch (err) { return fail(err, called); }
  changed();
  return say('Listo, dibujé tu diagrama. Puedes descargarlo como imagen.', { called });
}

export async function drawWithAi(called = false) {
  if (s.busy) return undefined;
  const text = s.text.trim();
  if (!text) return fail(new DiagramError('Describe primero el proceso que quieres dibujar.'), called);
  Object.assign(s, { busy: true, error: '' });
  changed();
  if (called) say('Dibujo el diagrama, dame un momento.', { called });
  try {
    const graph = await docsApi.diagram(text.slice(0, 2000));
    s.busy = false;
    show(graph);
    changed();
    return say('Listo, aquí está el diagrama: ' + graph.title + '.', { called });
  } catch (err) {
    s.busy = false;
    try { show(parseSteps(text)); } catch { return fail(err, called); }
    changed();
    return say('Lo dibujé sin IA con los pasos que me diste. ' + errorText(err), { called });
  }
}

export function describe(text, called) {
  s.text = text;
  return drawWithAi(called);
}

export async function save(kind, called = false) {
  if (!s.svg) return say('Todavía no hay un diagrama que descargar.', { called });
  try {
    if (kind === 'svg') download(safeFileName(s.title, 'svg'), toSvgText(s.svg), 'image/svg+xml');
    else download(safeFileName(s.title, 'png'), await toPng(s.svg), 'image/png');
    return say('Listo, descargué el diagrama.', { called });
  } catch (err) { return fail(err, called); }
}

export function render() {
  const area = el('textarea', {
    attrs: { rows: 6, maxlength: 2000, placeholder: EXAMPLE, 'aria-label': 'Pasos del proceso', 'data-key': 'dia-text' },
    on: { input: () => { s.text = area.value; } },
  });
  area.value = s.text;
  const lock = s.busy ? { disabled: '' } : {};
  return [
    el('p', { text: 'Escribe un paso por línea. Las preguntas se vuelven decisiones: «¿Hay stock? sí: Vender; no: Avisar».' }),
    area,
    el('div', { class: 'row-actions' }, [
      button('Dibujar', () => drawLocal(), { primary: true, attrs: { 'data-key': 'dia-draw', ...lock } }),
      button('Crear con IA', () => drawWithAi(), { attrs: { 'data-key': 'dia-ai', ...lock } }),
      s.text ? null : button('Ver un ejemplo', () => { s.text = EXAMPLE; drawLocal(); }, { attrs: { 'data-key': 'dia-example', ...lock } }),
    ]),
    s.busy ? el('p', { class: 'loading', text: 'Pensando el diagrama…', attrs: { role: 'status' } }) : null,
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    s.svg ? el('div', { class: 'diagram', attrs: { tabindex: 0, role: 'group', 'aria-label': 'Diagrama' } }, s.svg) : null,
    s.svg ? el('div', { class: 'row-actions' }, [
      button('Descargar imagen (PNG)', () => save('png'), { primary: true, attrs: { 'data-key': 'dia-png' } }),
      button('Descargar SVG', () => save('svg'), { attrs: { 'data-key': 'dia-svg' } }),
    ]) : null,
  ];
}
