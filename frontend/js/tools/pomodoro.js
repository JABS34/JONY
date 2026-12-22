// Pomodoro en marcha: reloj, avisos, ordenes y contador del panel izquierdo.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as store from '../core/storage.js';
import * as sound from '../core/sound.js';
import { duration } from '../study/ui.js';
import { wordsToNumbers } from './calc/words.js';
import * as P from './pomodoro-logic.js';

let s = P.idle();
export const get = () => s;
export const left = () => P.remaining(s, Date.now());
export const clockText = (ms = left()) => { const t = Math.ceil(ms / 1000); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const spoken = (ms) => duration(Math.max(1, Math.round(ms / 1000)), { spoken: true });
const minutes = (n) => n + (n === 1 ? ' minuto' : ' minutos');

function set(next) {
  s = next;
  store.set('pomodoro', JSON.stringify(s));
  paint();
  bus.emit('tools-changed');
}

function paint() {
  const row = byId('stat-pomodoro-row');
  row.hidden = s.status === 'idle';
  if (row.hidden) return;
  const node = byId('stat-pomodoro');
  node.dataset.state = s.status === 'paused' ? 'warn' : 'ok';
  node.textContent = P.PHASES[s.phase] + ' ' + clockText() + (s.status === 'paused' ? ' (pausa)' : '');
}

function phaseLine() {
  if (s.phase === 'work') return 'Empieza el bloque ' + s.round + ' de ' + s.settings.rounds + '. A concentrarse ' + minutes(s.settings.work) + '.';
  return (s.phase === 'long' ? 'Completaste la ronda. Descanso largo de ' : 'Buen trabajo. Descansa ') + minutes(s.settings[s.phase]) + '.';
}

function tick() {
  if (s.status !== 'running') return;
  if (left() > 0) { paint(); return; }
  set(P.advance(s, Date.now()));
  sound.play('alarm');
  say(phaseLine(), { called: true }); // lo pediste tu: se avisa aunque estes en concentracion
}

export function start(settings = s.settings, called = false) {
  set(P.start(settings, Date.now()));
  return say('Pomodoro en marcha: ' + minutes(s.settings.work) + ' de concentración.', { called });
}
export const configure = (patch) => { if (s.status === 'idle') set(P.idle({ ...s.settings, ...patch })); };
export function pause(called = false) { set(P.pause(s, Date.now())); return say('Pomodoro en pausa. Quedan ' + spoken(left()) + '.', { called }); }
export function resume(called = false) { set(P.resume(s, Date.now())); return say('Seguimos. Quedan ' + spoken(left()) + '.', { called }); }
export function skip(called = false) { set(P.advance(s, Date.now(), { counted: false })); return say(phaseLine(), { called }); }
export function stop(called = false) {
  const { done, settings } = s;
  set(P.idle(settings));
  return say('Pomodoro terminado. ' + (done ? 'Completaste ' + done + (done === 1 ? ' bloque.' : ' bloques.') : 'No llegaste a completar un bloque.'), { called });
}

export function init() {
  const running = () => s.status !== 'idle';
  registerIntent({
    id: 'pomodoro-start', group: 'Herramientas', title: 'Iniciar un pomodoro', priority: 51, maxWords: 14,
    patterns: [/^(?:(?:inicia|iniciar|empieza|empezar|arranca|pon|ponme|haz|quiero|comienza|activa|nuevo)(?: (?:un|el|con un))? )?pomodoro(?: (?:de|con) .+)?$/],
    examples: ['Inicia un pomodoro', 'Pomodoro de 40 minutos'],
    run: ({ clean, called }) => {
      if (s.status === 'paused') return resume(called);
      if (s.status === 'running') return say('Ya hay un pomodoro en marcha. Quedan ' + spoken(left()) + '.', { called });
      const text = wordsToNumbers(clean);
      const work = /\b(?:de|con) (\d+)\b/.exec(text);
      const rest = /\bdescansos? (?:de )?(\d+)\b/.exec(text);
      const bad = (m, [min, max]) => m && (Number(m[1]) < min || Number(m[1]) > max);
      if (bad(work, P.LIMITS.work)) return say('El bloque puede durar entre ' + P.LIMITS.work[0] + ' y ' + minutes(P.LIMITS.work[1]) + '.', { called });
      if (bad(rest, P.LIMITS.short)) return say('El descanso puede durar entre ' + P.LIMITS.short[0] + ' y ' + minutes(P.LIMITS.short[1]) + '.', { called });
      return start({ ...s.settings, ...(work ? { work: Number(work[1]) } : {}), ...(rest ? { short: Number(rest[1]) } : {}) }, called);
    },
  });
  const order = (id, title, verbs, run, examples) => registerIntent({
    id, group: 'Herramientas', title, priority: 52, maxWords: 6, when: running,
    patterns: [new RegExp('^(?:' + verbs + ')(?: (?:el|al|del|este))? (?:pomodoro|bloque|descanso)\\b')], examples, run: ({ called }) => run(called),
  });
  order('pomodoro-pause', 'Pausar el pomodoro', 'pausa|pausar|deten|detener|congela', (c) => (s.status === 'running' ? pause(c) : say('El pomodoro ya está en pausa.', { called: c })), ['Pausa el pomodoro']);
  order('pomodoro-resume', 'Reanudar el pomodoro', 'reanuda|reanudar|continua|sigue con|retoma', (c) => (s.status === 'paused' ? resume(c) : say('El pomodoro ya está en marcha.', { called: c })), ['Reanuda el pomodoro']);
  order('pomodoro-stop', 'Terminar el pomodoro', 'termina|terminar|cancela|cancelar|quita|para|parar|acaba', stop, ['Termina el pomodoro']);
  order('pomodoro-skip', 'Saltar a la siguiente fase', 'salta|saltar|omite|siguiente', skip, ['Salta el descanso']);
  registerIntent({
    id: 'pomodoro-left', group: 'Herramientas', title: 'Preguntar cuánto falta del pomodoro', priority: 50, maxWords: 9, when: running,
    patterns: [/^cuanto (?:tiempo )?(?:falta|queda|me falta|me queda)(?: (?:del|para|de|al|en el) .*(?:pomodoro|bloque|descanso|terminar|descansar))?$/],
    examples: ['Cuánto falta'],
    run: ({ called }) => say(P.PHASES[s.phase] + ': quedan ' + spoken(left()) + (s.status === 'paused' ? ', en pausa.' : '.'), { called }),
  });

  let raw = null;
  try { raw = JSON.parse(store.get('pomodoro') || 'null'); } catch { /* guardado ilegible */ }
  const { state, missed } = P.restore(raw, Date.now());
  set(state);
  if (missed) bus.on('app-ready', () => say('Tu pomodoro terminó mientras JONY estaba cerrado. Lo dejé en pausa: di «reanuda el pomodoro» para seguir.'));
  setInterval(tick, 500);
}
