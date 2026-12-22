// Panel "Documentos": Resumir archivo, Escribir y Tarea ULEAM.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { createTabPanel } from '../core/tab-panel.js';

const views = {
  files: () => import('./files-view.js'),
  write: () => import('./editor-view.js'),
  homework: () => import('./homework-view.js'),
};
const TABS = [
  { id: 'files', label: 'Resumir archivo', file: 'frontend/js/docs/files-view.js', load: views.files },
  { id: 'write', label: 'Escribir', file: 'frontend/js/docs/editor-view.js', load: views.write },
  { id: 'homework', label: 'Tarea ULEAM', file: 'frontend/js/docs/homework-view.js', load: views.homework },
];

export function init() {
  const panel = createTabPanel({ name: 'docs', tabs: TABS });
  const open = ({ tab, quiet = false, called = false } = {}) => {
    panel.open(tab);
    if (!quiet) say('Documentos: ' + panel.current().label.toLowerCase() + '.', { called });
  };
  bus.on('open-docs', open);
  bus.on('docs-changed', panel.schedule);
  byId('btn-docs').addEventListener('click', () => open({ quiet: true }));

  registerIntent({
    id: 'docs-open', group: 'Documentos', title: 'Abrir los documentos', priority: 40, maxWords: 9,
    patterns: [/^(?:abre|abreme|abrir|muestra|muestrame|ver|ve a|ir a|llevame a)\b.*\b(?:documentos?|editor|borrador)\b/, /^(?:documentos|mis documentos|panel de documentos)$/],
    examples: ['Abre los documentos', 'Abre mi borrador'],
    run: ({ clean, called }) => open({ tab: /\b(?:borrador|editor)\b/.test(clean) ? 'write' : undefined, called }),
  });
  registerIntent({
    id: 'docs-summary', group: 'Documentos', title: 'Resumir un PDF o Word', priority: 42, maxWords: 12,
    patterns: [/^(?:resume|resumeme|resumir|(?:hazme|haz|dame|quiero) un resumen de)\b.*\b(?:documento|archivo|pdf|word)\b/, /^(?:quiero )?(?:sube|subir|cargar|carga|lee|leer|analiza|analizar) (?:un|el|este|mi) (?:pdf|word|archivo)\b/],
    examples: ['Resume el documento', 'Quiero subir un PDF'],
    run: async ({ called }) => {
      open({ tab: 'files', quiet: true });
      return (await views.files()).summarize(called);
    },
  });
  registerIntent({
    id: 'docs-homework', group: 'Documentos', title: 'Ayuda con una tarea de la universidad', priority: 44, maxWords: 30,
    patterns: [/^(?:ayudame|ayuda|necesito ayuda|hazme|haz|prepara|preparame|redacta|escribe)\b.*\b(?:tarea|trabajo|ensayo|informe|investigacion)\b.*\b(?:universidad|universitari[oa]|uleam|academic[oa]|sobre|acerca de)\b/],
    examples: ['Ayúdame con un trabajo de la universidad sobre redes', 'Prepara un informe sobre energía solar'],
    run: async ({ text, called }) => {
      const topic = (/\b(?:sobre|acerca de|del tema(?: de)?)\s+(.+)$/i.exec(text) || ['', ''])[1].replace(/[.?!]+$/, '').trim();
      open({ tab: 'homework', quiet: true });
      if (!topic) return say('¿Sobre qué tema es el trabajo? Escríbelo, o dime: «prepara un informe sobre…» y el tema.', { called });
      return (await views.homework()).create({ topic, called });
    },
  });
  registerIntent({
    id: 'docs-polish', group: 'Documentos', title: 'Corregir el documento con IA', priority: 45, maxWords: 9,
    patterns: [/^(?:corrige|corregir|revisa la ortografia de|mejora la redaccion de)\b.*\b(?:documento|borrador|texto|ortografia|dictado)\b/, /^(?:haz|pon|hazlo|ponlo)\b.*\bformal\b/],
    examples: ['Corrige el documento', 'Haz el texto más formal'],
    run: async ({ clean, called }) => {
      open({ tab: 'write', quiet: true });
      return (await views.write()).polish(/\bformal\b/.test(clean) ? 'formal' : 'correct', called);
    },
  });
}
