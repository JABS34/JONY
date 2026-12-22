// Panel "Estudio": pestanas Practicar, Tiempo y Estadistica.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { createTabPanel } from '../core/tab-panel.js';
import * as state from './state.js';
import { setKind } from './practice-view.js';

const TABS = [
  { id: 'practice', label: 'Practicar', file: 'frontend/js/study/practice-view.js', load: () => import('./practice-view.js') },
  { id: 'time', label: 'Tiempo', file: 'frontend/js/study/time-view.js', load: () => import('./time-view.js') },
  { id: 'stats', label: 'Estadística', file: 'frontend/js/study/stats-view.js', load: () => import('./stats-view.js') },
];

export function init() {
  const panel = createTabPanel({ name: 'study', tabs: TABS, before: () => state.load() });
  const open = ({ tab, kind, quiet = false, called = false } = {}) => {
    if (kind) setKind(kind);
    panel.open(tab);
    if (!quiet) say('Modo estudio: ' + panel.current().label.toLowerCase() + '.', { called });
  };
  bus.on('open-study', open);
  for (const event of ['study-changed', 'practice-changed', 'study-redraw']) bus.on(event, panel.schedule);
  byId('btn-study').addEventListener('click', () => open({ quiet: true }));
  registerIntent({
    id: 'study-open', group: 'Estudio', title: 'Abrir el panel de estudio', priority: 30, maxWords: 7,
    patterns: [/^(?:abre|abreme|muestra|muestrame|ver|ve a|ir a|llevame a)\b.*\b(?:estudio|materias|quizzes|practicar)\b/, /^(?:estudio|panel de estudio|modo estudio|quiero estudiar|mis materias)$/],
    examples: ['Abre el estudio', 'Modo estudio'],
    run: ({ clean, called }) => open({ tab: /\btiempo\b/.test(clean) ? 'time' : 'practice', called }),
  });
}
