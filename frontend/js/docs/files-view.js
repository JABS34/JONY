// Pestana "Resumir archivo": elegir o soltar un PDF, Word o texto; leerlo aqui mismo y resumirlo.
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { button, errorText } from '../study/ui.js';
import { summaryCard } from '../study/summary-card.js';
import { FileError, readFile } from './read-file.js';
import { summarizeDocument } from './summarize.js';
import { countWords } from './model.js';
import * as docsApi from './api.js';
import * as draft from './draft.js';

const s = { file: null, status: '', error: '', result: null, abort: null };
const changed = () => bus.emit('docs-changed');

export async function load(file) {
  if (s.abort) s.abort.abort();
  const abort = new AbortController();
  Object.assign(s, { file: null, result: null, error: '', status: 'Leyendo ' + file.name + '…', abort });
  changed();
  try {
    const doc = await readFile(file, { signal: abort.signal, onProgress: (i, n) => { if (s.abort === abort && (i % 5 === 0 || i === n)) { s.status = 'Leyendo página ' + i + ' de ' + n + '…'; changed(); } } });
    if (s.abort !== abort) return;
    s.file = doc;
    say('Leí «' + doc.name + '»: ' + countWords(doc.text) + ' palabras. Pulsa «Resumir» o di «resume el documento».');
  } catch (err) {
    if (s.abort !== abort) return;
    s.error = err instanceof FileError ? err.message : 'No pude leer ese archivo: ' + errorText(err);
    say(s.error);
  }
  s.status = ''; s.abort = null;
  changed();
}

export async function summarize(called = false) {
  if (!s.file) return say('Primero elige el archivo: arrástralo a la pantalla o pulsa «Elegir archivo».', { called });
  if (s.abort) return undefined;
  const abort = new AbortController();
  Object.assign(s, { abort, result: null, error: '', status: 'Resumiendo…' });
  changed();
  if (called) say('Dame un momento, estoy leyendo el documento.', { called });
  try {
    const r = await summarizeDocument(s.file.text, (t, stage) => docsApi.summarizePart(t, stage, abort.signal), (i, n) => { s.status = 'Resumiendo parte ' + (i + 1) + ' de ' + n + '…'; changed(); });
    if (s.abort !== abort) return undefined;
    Object.assign(s, { abort: null, status: '', result: { title: 'Resumen de ' + s.file.name, ...r } });
    changed();
    return say(called ? r.summary.replace(/^- /gm, '').replace(/\n+/g, ' ') : 'Listo, aquí tienes el resumen de tu documento.', { called });
  } catch (err) {
    if (s.abort !== abort) return undefined;
    Object.assign(s, { abort: null, status: '', error: errorText(err) });
    changed();
    return say(s.error, { called });
  }
}

function cancel() {
  if (s.abort) s.abort.abort();
  Object.assign(s, { abort: null, status: '' });
  changed();
}

export function render() {
  const picker = el('input', { class: 'sr-only', attrs: { type: 'file', id: 'doc-file', 'aria-label': 'Archivo para resumir', accept: '.pdf,.docx,.txt,.md', tabindex: -1 }, on: { change: () => { if (picker.files[0]) load(picker.files[0]); } } });
  const zone = el('div', {
    class: 'dropzone',
    on: {
      dragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
      dragleave: () => zone.classList.remove('over'),
      drop: (e) => { e.preventDefault(); zone.classList.remove('over'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) load(f); },
    },
  }, [
    el('p', { text: s.file ? s.file.name : 'Arrastra aquí un PDF, Word (.docx) o texto' }),
    s.file ? el('p', { class: 'muted', text: countWords(s.file.text) + ' palabras' + (s.file.pages ? ' · ' + s.file.pages + (s.file.pages === 1 ? ' página' : ' páginas') : '') + (s.file.truncated ? ' (leí las primeras 400)' : '') }) : null,
    button(s.file ? 'Elegir otro archivo' : 'Elegir archivo', () => picker.click(), { primary: !s.file, attrs: { 'data-key': 'doc-pick' } }),
    picker,
  ]);
  return [
    zone,
    s.status ? el('p', { class: 'loading', text: s.status, attrs: { role: 'status' } }) : null,
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    el('div', { class: 'row-actions' }, [
      s.file && !s.abort ? button('Resumir', () => summarize(), { primary: true, attrs: { 'data-key': 'doc-sum' } }) : null,
      s.abort ? button('Cancelar', cancel, { attrs: { 'data-key': 'doc-cancel' } }) : null,
    ]),
    s.result ? summaryCard(s.result, [button('Pasar a mi documento', () => {
      const { text } = draft.get();
      draft.update({ text: (text.trim() ? text.trimEnd() + '\n' : '') + '# ' + s.result.title + '\n' + s.result.summary + '\n' });
      bus.emit('open-docs', { tab: 'write', quiet: true });
    }, { small: true })]) : null,
    s.file ? el('details', { class: 'more' }, [el('summary', { text: 'Ver el texto que leí' }), el('pre', { class: 'plain', text: s.file.text.slice(0, 20000) + (s.file.text.length > 20000 ? '\n…' : '') })]) : null,
    el('p', { class: 'muted', text: 'El archivo se lee en tu navegador y no se guarda. Al resumir, con la IA activa se envía a Claude solo su texto; sin IA, no sale nada de tu computadora.' }),
  ];
}
