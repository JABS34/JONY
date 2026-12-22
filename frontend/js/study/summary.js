// Resumenes: de un texto pegado (con IA, o sin ella con las frases clave) o de un tema (solo con IA).
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as state from './state.js';
import { button, errorText } from './ui.js';

export const MAX_BYTES = 14000; // el servidor admite 16 KB por peticion
const form = { text: '', busy: false, error: '', result: null };

const bytes = (s) => new TextEncoder().encode(JSON.stringify(s)).length;

export async function run({ text = '', topic = '', called = false }) {
  if (form.busy) return undefined;
  if (text && text.trim().length < 80) form.error = 'Pega un texto un poco más largo (al menos 80 caracteres).';
  else if (text && bytes(text) > MAX_BYTES) form.error = 'El texto es demasiado largo para resumirlo de una vez. Divídelo en partes.';
  else form.error = '';
  form.result = null;
  if (form.error) { bus.emit('study-redraw'); return say(form.error, { called }); }
  form.busy = true;
  bus.emit('study-redraw');
  if (called) say('Dame un momento, preparo el resumen.', { called });
  try {
    const { summary, source, notice } = await state.summarize(text ? { text } : { topic });
    form.result = { title: topic ? 'Resumen: ' + topic : 'Resumen de tu texto', summary, source, notice };
    form.busy = false;
    bus.emit('study-redraw');
    return say(called || topic ? spoken(form.result) : 'Listo, aquí tienes el resumen.', { called });
  } catch (err) {
    form.busy = false;
    form.error = errorText(err);
    bus.emit('study-redraw');
    return say(form.error, { called });
  }
}

const spoken = (r) => r.summary.replace(/^- /gm, '').replace(/\n+/g, ' ');

export function view() {
  const area = el('textarea', {
    attrs: { rows: 8, maxlength: 14000, placeholder: 'Pega aquí el texto que quieres resumir', 'aria-label': 'Texto para resumir', 'data-key': 'study-text' },
    on: { input: () => { form.text = area.value; } },
  });
  area.value = form.text;
  const r = form.result;
  return [
    area,
    el('div', { class: 'row-actions' }, [
      button(form.busy ? 'Resumiendo…' : 'Resumir', () => run({ text: form.text.trim() || ' ' }), { primary: true, attrs: { 'data-key': 'study-sum', ...(form.busy ? { disabled: '' } : {}) } }),
      form.text ? button('Vaciar', () => { form.text = ''; form.result = null; form.error = ''; bus.emit('study-redraw'); }) : null,
    ]),
    el('p', { class: 'muted', text: 'Con la IA activa, el texto se envía a Claude para resumirlo. Sin IA, elijo las frases más importantes en tu computadora.' }),
    form.error ? el('p', { class: 'error-text', text: form.error, attrs: { role: 'alert' } }) : null,
    r ? el('article', { class: 'card summary' }, [
      el('h4', { text: r.title }),
      ...r.summary.split('\n').filter((l) => l.trim()).map((l) => el('p', { class: l.startsWith('- ') ? 'bullet' : '', text: l.replace(/^- /, '') })),
      r.notice ? el('p', { class: 'muted', text: r.notice }) : null,
      button('Leer en voz alta', () => say(spoken(r), { called: true }), { small: true }),
    ]) : null,
  ];
}

export function init() {
  registerIntent({
    id: 'study-summary', group: 'Estudio', title: 'Resumir un tema o un texto', priority: 31, maxWords: 20,
    patterns: [/^(?:resumeme|resume|hazme un resumen|haz un resumen|dame un resumen|resumen|quiero un resumen|resumir)\b(?!.*\b(?:dia|hoy|agenda|semana|documento|archivo|pdf|word)\b)/],
    examples: ['Hazme un resumen del modelo OSI', 'Resúmeme la ley de Fitts'],
    run: ({ text, called }) => {
      const topic = text.replace(/^\s*(?:res[uú]meme|resume|resumir|(?:h[aá]zme|haz|dame|quiero) un resumen|resumen)\s*/i, '')
        .replace(/^(?:(?:sobre|acerca de|del tema(?: de)?|de(?:l)?|el tema(?: de)?)\s+)/i, '').replace(/[.?!]+$/, '').trim().slice(0, 80);
      bus.emit('open-study', { tab: 'practice', kind: 'summary', quiet: true });
      if (!topic || /^(?:este|un|el|mi) texto$/i.test(topic)) return say('Pega el texto en pantalla, o dime el tema. Por ejemplo: «resumen del modelo OSI».', { called });
      return run({ topic, called });
    },
  });
}
