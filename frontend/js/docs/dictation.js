// Dictado manos libres: mientras dura, todo lo que dices se escribe en el documento.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as capture from '../core/voice-capture.js';
import { countWords, parseBlocks } from './model.js';
import { appendDictation, dictationControl } from './dictation-text.js';
import * as draft from './draft.js';
import { exportDraft } from './export.js';

const undo = [];
let on = false;
export const isOn = () => on;

function onText(text) {
  const control = dictationControl(text);
  if (control === 'stop') { stop(); return true; }
  if (control === 'undo') {
    if (undo.length) draft.update({ text: undo.pop() }, { redraw: true });
    return true;
  }
  if (control === 'read') { readAloud(); return true; }
  const before = draft.get().text;
  undo.push(before);
  if (undo.length > 50) undo.shift();
  draft.update({ text: appendDictation(before, text) }, { redraw: true });
  return true;
}

export function start(called = true) {
  if (byId('btn-mic').disabled) return say('Tu navegador no tiene reconocimiento de voz. Usa Chrome o Edge para dictar.', { called });
  on = true;
  undo.length = 0;
  capture.start({ id: 'dictation', status: 'Dictando… Di «termina el dictado» para parar', onText });
  bus.emit('docs-changed');
  if (byId('btn-mic').getAttribute('aria-pressed') !== 'true') bus.emit('mic-request');
  return say('Te escucho. Dicta con calma: puedes decir «punto y aparte», «coma» o «título». Al acabar di «termina el dictado».', { called });
}

export function stop({ silent = false } = {}) {
  if (!on) return undefined;
  on = false;
  capture.stop('dictation');
  draft.flush();
  bus.emit('docs-changed');
  if (silent) return undefined;
  const n = countWords(draft.get().text);
  return say('Dictado terminado: ' + n + (n === 1 ? ' palabra' : ' palabras') + '. ¿Lo descargo en Word o en PDF?', { called: true });
}

export function readAloud() {
  const blocks = parseBlocks(draft.get().text);
  return say(blocks.length ? blocks.map((b) => b.text).join('. ').slice(0, 3000) : 'El documento está vacío.', { called: true });
}

export function init() {
  registerIntent({
    id: 'dictation-start', group: 'Documentos', title: 'Dictar un documento', priority: 47, maxWords: 14,
    patterns: [/^(?:(?:empieza|empezar|quiero|voy|vamos|inicia|iniciar)(?: a| el| un)? )?(?:dictar|dictado|dictarte|toma nota de lo que dicto)\b/, /^(?:escribe|escribir) (?:lo que (?:digo|te dicto)|un documento)\b/],
    examples: ['Quiero dictar un documento', 'Empieza el dictado'],
    run: ({ text, called }) => {
      const named = /\b(?:llamado|titulado|con t[ií]tulo|que se llame)\s+(.+)$/i.exec(text);
      if (named) draft.update({ title: named[1].replace(/[.,]$/, '').slice(0, 150) });
      bus.emit('open-docs', { tab: 'write', quiet: true });
      return start(called);
    },
  });
  registerIntent({
    id: 'dictation-stop', group: 'Documentos', title: 'Terminar el dictado', priority: 48, maxWords: 5, when: () => on,
    patterns: [/\b(?:termina|terminar|para|deten|fin|acaba|cierra)\b.*\b(?:dictado|dictar)\b/],
    examples: ['Termina el dictado'],
    run: () => stop(),
  });
  registerIntent({
    id: 'doc-export', group: 'Documentos', title: 'Descargar el documento en Word o PDF', priority: 46, maxWords: 10,
    patterns: [/^(?:descarga|descargalo|descargar|exporta|exportalo|exportar|guarda|guardalo|guardar|baja|bajalo|en|bajame|pasalo a)\b.*\b(?:word|pdf|docx)\b/, /^(?:word|pdf)$/],
    examples: ['Descárgalo en Word', 'Guarda el documento en PDF'],
    run: ({ clean, called }) => exportDraft(/\bpdf\b/.test(clean) ? 'pdf' : 'docx', called),
  });
  registerIntent({
    id: 'doc-read', group: 'Documentos', title: 'Leer el documento en voz alta', priority: 46, maxWords: 7,
    patterns: [/^(?:lee|leeme|leer) (?:el|mi|lo) ?(?:documento|dictado|borrador|que llevo)\b/],
    examples: ['Léeme el documento'],
    run: readAloud,
  });
  bus.on('panel-closed', () => stop({ silent: true }));
}
