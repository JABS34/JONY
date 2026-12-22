// Piezas de pantalla compartidas por las pestanas de estudio.
import { el } from '../core/dom.js';

export const errorText = (err) => (err && err.message) || 'No pude completar eso.';

export function button(text, onClick, { primary = false, small = false, attrs = {}, cls = '' } = {}) {
  return el('button', {
    class: 'btn' + (primary ? ' btn-primary' : '') + (small ? ' btn-small' : '') + (cls ? ' ' + cls : ''),
    text, attrs: { type: 'button', ...attrs }, on: { click: onClick },
  });
}

export function field(label, control) {
  return el('label', { class: 'field' }, [el('span', { class: 'field-label', text: label }), control]);
}

export function select(options, value, attrs = {}, onChange) {
  const node = el('select', { attrs, on: onChange ? { change: () => onChange(node.value) } : {} },
    options.map(([v, text]) => el('option', { text, attrs: { value: v } })));
  if (value !== undefined && value !== null) node.value = value;
  return node;
}

export function bar(ratio, label) {
  const fill = el('span', { class: 'fill' });
  fill.style.width = Math.round(Math.min(1, Math.max(0, ratio)) * 100) + '%';
  return el('div', { class: 'progress', attrs: { role: 'img', 'aria-label': label } }, fill);
}

// 3725 -> "1 h 2 min"; para voz: "1 hora y 2 minutos"
export function duration(seconds, { spoken = false } = {}) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (!h && !m) return spoken ? 'menos de un minuto' : seconds + ' s';
  const parts = [];
  if (h) parts.push(spoken ? h + (h === 1 ? ' hora' : ' horas') : h + ' h');
  if (m) parts.push(spoken ? m + (m === 1 ? ' minuto' : ' minutos') : m + ' min');
  return parts.join(spoken ? ' y ' : ' ');
}

export function clock(seconds) {
  const p = (n) => String(n).padStart(2, '0');
  return p(Math.floor(seconds / 3600)) + ':' + p(Math.floor((seconds % 3600) / 60)) + ':' + p(seconds % 60);
}
