// Pestana "Tarea ULEAM": datos de la portada y borrador del trabajo (con IA, o una estructura guiada sin ella).
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { button, errorText, field } from '../study/ui.js';
import * as draft from './draft.js';
import * as docsApi from './api.js';

const s = { topic: '', instructions: '', busy: false, error: '', notice: '' };
const changed = () => bus.emit('docs-changed');
const COVER = [['faculty', 'Facultad'], ['career', 'Carrera'], ['subject', 'Asignatura'], ['author', 'Autor'], ['teacher', 'Docente'], ['period', 'Período académico'], ['place', 'Ciudad']];

export async function create({ topic = s.topic, called = false } = {}) {
  if (s.busy) return undefined;
  s.topic = topic.trim().slice(0, 200);
  s.error = ''; s.notice = '';
  if (!s.topic) { s.error = 'Escribe el tema del trabajo.'; changed(); return say(s.error, { called }); }
  s.busy = true;
  changed();
  if (called) say('Preparo el borrador de tu trabajo. Dame un momento.', { called });
  try {
    const { subject } = draft.get().cover;
    const r = await docsApi.homework({ topic: s.topic, ...(subject.trim() ? { subject: subject.trim().slice(0, 80) } : {}), ...(s.instructions.trim() ? { instructions: s.instructions.trim() } : {}) });
    s.busy = false;
    s.notice = r.notice;
    draft.replace({ title: r.title, format: 'uleam', text: r.sections.map((x) => '# ' + x.heading + '\n' + x.text).join('\n\n') + '\n\n# Referencias\n[agregar fuente]\n' });
    bus.emit('open-docs', { tab: 'write', quiet: true });
    return say(r.notice, { called });
  } catch (err) {
    Object.assign(s, { busy: false, error: errorText(err) });
    changed();
    return say(s.error, { called });
  }
}

export function render() {
  const { cover } = draft.get();
  const topic = el('input', { attrs: { type: 'text', maxlength: 200, placeholder: 'Por ejemplo: Seguridad en redes inalámbricas', 'data-key': 'hw-topic', autocomplete: 'off' }, on: { input: () => { s.topic = topic.value; } } });
  topic.value = s.topic;
  const notes = el('textarea', { attrs: { rows: 4, maxlength: 1500, placeholder: 'Pega aquí lo que pidió el docente (opcional)', 'data-key': 'hw-notes' }, on: { input: () => { s.instructions = notes.value; } } });
  notes.value = s.instructions;
  const inputs = COVER.map(([key, label]) => {
    const input = el('input', { attrs: { type: 'text', maxlength: 120, 'data-key': 'hw-' + key, autocomplete: 'off' }, on: { input: () => draft.update({ cover: { [key]: input.value } }) } });
    input.value = cover[key];
    return field(label, input);
  });
  return [
    field('Tema del trabajo', topic),
    field('Indicaciones', notes),
    el('h3', { text: 'Portada' }),
    el('div', { class: 'form-grid' }, inputs),
    el('div', { class: 'row-actions' }, [button(s.busy ? 'Preparando…' : 'Preparar borrador', () => create(), { primary: true, attrs: { 'data-key': 'hw-go', ...(s.busy ? { disabled: '' } : {}) } })]),
    s.busy ? el('p', { class: 'loading', text: 'Escribiendo el borrador, puede tardar hasta un minuto…', attrs: { role: 'status' } }) : null,
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    el('p', { class: 'muted', text: 'Formato según la guía de la ULEAM PAT-04-F-019: A4, márgenes de 2,54 cm, Times New Roman 12, interlineado 1,5 y texto justificado. La guía no fija la portada; si tu docente pide otra, cámbiala en Word.' }),
  ];
}
