// Borrador del documento que estas escribiendo. Se guarda en este navegador para no perderlo al recargar;
// el archivo de verdad es el Word o PDF que descargas.
import * as store from '../core/storage.js';
import { bus } from '../core/bus.js';
import { CONFIG } from '../core/config.js';

const EMPTY = { title: '', format: 'simple', text: '', cover: { faculty: '', career: 'Ingeniería en Sistemas', subject: '', author: CONFIG.userName, teacher: '', period: '', place: 'Manta – Manabí – Ecuador' } };
const MAX_TEXT = 200000;
let draft = null;
let timer = 0;
let saved = true;

function read() {
  let raw = null;
  try { raw = JSON.parse(store.get('doc-draft') || 'null'); } catch { /* guardado ilegible: se empieza de cero */ }
  const text = (v, fallback) => (typeof v === 'string' ? v : fallback);
  const r = raw && typeof raw === 'object' ? raw : {};
  const c = r.cover && typeof r.cover === 'object' ? r.cover : {};
  return {
    title: text(r.title, ''), text: text(r.text, ''), format: r.format === 'uleam' ? 'uleam' : 'simple',
    cover: Object.fromEntries(Object.entries(EMPTY.cover).map(([k, v]) => [k, text(c[k], v)])),
  };
}

export function get() {
  if (!draft) draft = read();
  return draft;
}

export const isSaved = () => saved;

export function flush() {
  clearTimeout(timer);
  timer = 0;
  if (draft) saved = store.set('doc-draft', JSON.stringify(draft));
}

export function update(patch, { redraw = false } = {}) {
  const d = get();
  Object.assign(d, patch, patch.cover ? { cover: { ...d.cover, ...patch.cover } } : {});
  if (d.text.length > MAX_TEXT) d.text = d.text.slice(0, MAX_TEXT);
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
  if (redraw) bus.emit('docs-changed');
}

// Cambios grandes hechos por JONY (corregir, pasar un trabajo, vaciar): se pueden deshacer una vez.
let previous = null;
export const canUndo = () => Boolean(previous);
export function replace(patch) {
  const { title, text, format } = get();
  previous = { title, text, format };
  update(patch, { redraw: true });
  flush();
}
export function undoReplace() {
  if (!previous) return;
  const back = previous;
  previous = null;
  update(back, { redraw: true });
  flush();
}

// Documento nuevo: conserva los datos de portada que se repiten (facultad, carrera, autor…).
export function reset() {
  replace({ title: '', text: '', cover: { subject: '', teacher: '' } });
}

window.addEventListener('pagehide', flush);
