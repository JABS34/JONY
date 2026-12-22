// Pestana "Conversor" y orden «convierte…».
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { button, field, select } from '../study/ui.js';
import { fmt, parseNumber } from '../study/stats/numbers.js';
import { BASES, GROUPS, convert, convertBase, parseConversion, unitName } from './convert.js';

const s = { group: 'longitud', value: '1', from: 'km', to: 'mi' };
const options = () => [...Object.entries(GROUPS).map(([id, g]) => [id, g.label]), ['bases', 'Bases numéricas']];
const units = () => (s.group === 'bases' ? Object.entries(BASES).map(([b, name]) => [b, name.charAt(0).toUpperCase() + name.slice(1)]) : Object.entries(GROUPS[s.group].units).map(([id, [name]]) => [id, name]));

function setGroup(group) {
  s.group = group;
  const list = units();
  [s.from, s.to] = group === 'bases' ? ['10', '2'] : [list[0][0], list[1][0]];
}

function result() {
  if (!s.value.trim()) return { text: 'Escribe un valor.' };
  if (s.group === 'bases') {
    const r = convertBase(s.value, Number(s.from), Number(s.to));
    return r === null ? { error: 'Ese número no es ' + BASES[s.from] + ' válido (entero sin signo).' } : { text: s.value.trim().toUpperCase() + ' en ' + BASES[s.from] + ' = ' + r + ' en ' + BASES[s.to], value: r };
  }
  const n = parseNumber(s.value);
  if (!Number.isFinite(n)) return { error: 'Escribe un número, por ejemplo 2,5.' };
  const r = convert(n, s.group, s.from, s.to);
  return Number.isNaN(r) ? { error: 'Esa temperatura está por debajo del cero absoluto.' } : { text: fmt(n) + ' ' + unitName(s.group, s.from) + ' = ' + fmt(r) + ' ' + unitName(s.group, s.to) };
}

export function render({ rerender }) {
  const out = el('p', { class: 'result-big', attrs: { role: 'status' } });
  const paint = () => { const r = result(); out.textContent = r.error || r.text; out.classList.toggle('error-text', Boolean(r.error)); };
  const input = el('input', { attrs: { type: 'text', maxlength: 260, autocomplete: 'off', 'data-key': 'conv-value' }, on: { input: () => { s.value = input.value; paint(); } } });
  input.value = s.value;
  paint();
  return [
    field('Qué convertir', select(options(), s.group, { 'data-key': 'conv-group' }, (v) => { setGroup(v); rerender(); })),
    el('div', { class: 'form-grid' }, [
      field('Valor', input),
      field('De', select(units(), s.from, { 'data-key': 'conv-from' }, (v) => { s.from = v; paint(); })),
      field('A', select(units(), s.to, { 'data-key': 'conv-to' }, (v) => { s.to = v; paint(); })),
    ]),
    out,
    el('div', { class: 'row-actions' }, [button('Intercambiar', () => { [s.from, s.to] = [s.to, s.from]; rerender(); }, { attrs: { 'data-key': 'conv-swap' } })]),
    s.group === 'datos' ? el('p', { class: 'muted', text: '1 kilobyte son 1000 bytes (sistema decimal); 1 kibibyte son 1024. Windows muestra «GB» pero cuenta en gibibytes.' }) : null,
  ];
}

export function init() {
  registerIntent({
    id: 'convert', group: 'Herramientas', title: 'Convertir unidades y bases', priority: 49, maxWords: 16, when: (clean, original) => Boolean(parseConversion(original)),
    patterns: [/./],
    examples: ['Convierte 5 millas a kilómetros', 'Cuántos gramos son 3 libras', '255 a binario', 'FF de hexadecimal a decimal'],
    run: ({ text, called }) => {
      const p = parseConversion(text);
      if (p.kind === 'mismatch') return say('No puedo pasar de ' + unitName(p.from.group, p.from.id) + ' a ' + unitName(p.to.group, p.to.id) + ': miden cosas distintas.', { called });
      Object.assign(s, p.kind === 'base' ? { group: 'bases', value: p.value } : { group: p.group, value: fmt(p.value).replace(/ /g, '') }, { from: String(p.from), to: String(p.to) });
      bus.emit('tools-changed');
      const r = result();
      return say(r.error || r.text + '.', { called });
    },
  });
}
