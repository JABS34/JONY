// Pestana "Escribir": editor sencillo, dictado, correccion con IA y descarga en Word o PDF.
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { button, errorText, field, select } from '../study/ui.js';
import * as draft from './draft.js';
import * as dictation from './dictation.js';
import * as docsApi from './api.js';
import { exportDraft } from './export.js';
import { presentDraft } from '../present/present.js';
import { countWords } from './model.js';
import { splitByBytes } from './chunks.js';

const MAX_POLISH_PARTS = 10;
const s = { busy: '', error: '' };
const changed = () => bus.emit('docs-changed');

export async function polish(action, called = false) {
  if (s.busy) return undefined;
  const before = draft.get().text;
  if (!before.trim()) return say('El documento está vacío. Escribe o dicta algo primero.', { called });
  const parts = splitByBytes(before, 5500);
  if (parts.length > MAX_POLISH_PARTS) return say('El documento es muy largo para corregirlo de una vez. Hazlo por partes.', { called });
  dictation.stop({ silent: true });
  s.error = '';
  try {
    const out = [];
    for (const [i, part] of parts.entries()) {
      s.busy = 'Corrigiendo' + (parts.length > 1 ? ' parte ' + (i + 1) + ' de ' + parts.length : '') + '…';
      changed();
      out.push((await docsApi.polish(part, action)).text);
    }
    s.busy = '';
    if (draft.get().text !== before) { changed(); return say('Cambiaste el texto mientras corregía, así que dejé tu versión. Pídemelo otra vez cuando termines.', { called }); }
    draft.replace({ text: out.join('\n') });
    return say(action === 'formal' ? 'Listo, le di un tono más formal. Revísalo; si no te gusta, pulsa «Deshacer».' : 'Listo, corregí el texto. Si algo no te gusta, pulsa «Deshacer».', { called });
  } catch (err) {
    Object.assign(s, { busy: '', error: errorText(err) });
    changed();
    return say(s.error, { called });
  }
}

export function render() {
  const d = draft.get();
  const on = dictation.isOn();
  const title = el('input', { attrs: { type: 'text', maxlength: 150, placeholder: 'Título del documento', 'data-key': 'doc-title', autocomplete: 'off' }, on: { input: () => draft.update({ title: title.value }) } });
  title.value = d.title;
  const count = el('p', { class: 'muted' });
  const showCount = () => { const n = countWords(draft.get().text); count.textContent = n + (n === 1 ? ' palabra' : ' palabras') + (draft.isSaved() ? ' · borrador guardado en este navegador' : ' · no pude guardar el borrador: descárgalo antes de cerrar'); };
  const area = el('textarea', {
    class: 'doc-area', attrs: { rows: 14, placeholder: 'Escribe aquí o pulsa «Dictar»', 'aria-label': 'Texto del documento', 'data-key': 'doc-text', ...(on ? { readonly: '' } : {}) },
    on: { input: () => { draft.update({ text: area.value }); showCount(); } },
  });
  area.value = d.text;
  if (on) queueMicrotask(() => { area.scrollTop = area.scrollHeight; });
  showCount();
  const lock = s.busy ? { disabled: '' } : {};
  return [
    el('div', { class: 'form-grid' }, [
      field('Título', title),
      field('Formato', select([['simple', 'Sencillo'], ['uleam', 'Académico ULEAM, con portada']], d.format, { 'data-key': 'doc-format' }, (v) => draft.update({ format: v }, { redraw: true }))),
    ]),
    el('div', { class: 'row-actions' }, [
      button(on ? 'Terminar dictado' : 'Dictar', () => (on ? dictation.stop() : dictation.start(false)), { primary: true, attrs: { 'data-key': 'doc-dictate', 'aria-pressed': String(on), ...lock } }),
      button('Corregir con IA', () => polish('correct'), { attrs: { 'data-key': 'doc-correct', ...lock } }),
      button('Hacerlo formal', () => polish('formal'), { attrs: { 'data-key': 'doc-formal', ...lock } }),
      draft.canUndo() ? button('Deshacer', draft.undoReplace, { attrs: { 'data-key': 'doc-undo', ...lock } }) : null,
      d.text || d.title ? button('Nuevo', draft.reset, { attrs: { 'data-key': 'doc-new', ...lock } }) : null,
    ]),
    s.busy ? el('p', { class: 'loading', text: s.busy, attrs: { role: 'status' } }) : null,
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    area,
    count,
    el('div', { class: 'row-actions' }, [
      button('Descargar Word', () => exportDraft('docx'), { primary: true, attrs: { 'data-key': 'doc-docx' } }),
      button('Descargar PDF', () => exportDraft('pdf'), { attrs: { 'data-key': 'doc-pdf' } }),
      button('Presentar', () => presentDraft(), { attrs: { 'data-key': 'doc-present' } }),
    ]),
    d.format === 'uleam' ? el('p', { class: 'muted', text: 'Los datos de la portada están en la pestaña «Tarea ULEAM».' }) : null,
    el('details', { class: 'more' }, [
      el('summary', { text: 'Cómo dar formato y dictar' }),
      el('p', { text: 'Escribe «# » para un título, «## » para un subtítulo y «- » para una lista. Al dictar puedes decir: título Introducción, viñeta, coma, punto y aparte, dos puntos, abre paréntesis, borra eso, lee lo que llevo y termina el dictado.' }),
    ]),
  ];
}
