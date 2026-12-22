// Panel "Herramientas": Pomodoro, Calculadora, Conversor, Respaldo y Gestos.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { createTabPanel } from '../core/tab-panel.js';

const TABS = [
  { id: 'pomodoro', label: 'Pomodoro', file: 'frontend/js/tools/pomodoro-view.js', load: () => import('./pomodoro-view.js') },
  { id: 'calc', label: 'Calculadora', file: 'frontend/js/tools/calc-view.js', load: () => import('./calc-view.js') },
  { id: 'convert', label: 'Conversor', file: 'frontend/js/tools/convert-view.js', load: () => import('./convert-view.js') },
  { id: 'backup', label: 'Respaldo', file: 'frontend/js/tools/backup-view.js', load: () => import('./backup-view.js') },
  { id: 'gestures', label: 'Gestos', file: 'frontend/js/gestures/gestures-view.js', load: () => import('../gestures/gestures-view.js') },
];
const WORDS = [['calc', /\bcalculadora\b/], ['convert', /\bconversor\b/], ['backup', /\b(?:respaldos?|copias? de seguridad)\b/], ['gestures', /\bgestos\b/], ['pomodoro', /\bpomodoro\b/]];

export function init() {
  const panel = createTabPanel({ name: 'tools', tabs: TABS });
  const open = ({ tab, quiet = false, called = false } = {}) => {
    panel.open(tab);
    if (!quiet) say(panel.current().label + '.', { called });
  };
  bus.on('open-tools', open);
  bus.on('tools-changed', panel.schedule);
  byId('btn-tools').addEventListener('click', () => open({ quiet: true }));
  registerIntent({
    id: 'tools-open', group: 'Herramientas', title: 'Abrir las herramientas', priority: 53, maxWords: 7,
    patterns: [/^(?:abre|abreme|muestra|muestrame|ver|ve a|ir a)\b.*\b(?:herramientas|calculadora|conversor|respaldos?|copias? de seguridad|gestos|pomodoro)\b/, /^(?:herramientas|calculadora|conversor)$/],
    examples: ['Abre las herramientas', 'Abre la calculadora'],
    run: ({ clean, called }) => { const hit = WORDS.find(([, re]) => re.test(clean)); return open({ tab: hit && hit[0], called }); },
  });
}
