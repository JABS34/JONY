// Cronometro de estudio por materia: ordenes de voz/texto y el contador del panel izquierdo.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as state from './state.js';
import { findSubject } from './parse.js';
import { sumSeconds, totals } from './totals.js';
import { clock, duration } from './ui.js';

const joinNames = (list) => list.map((s) => s.name).join(', ');

// Envuelve una accion: carga el estado y convierte cualquier error en un aviso hablado.
const safely = (fn) => async (ctx) => {
  try { await state.load(); return await fn(ctx); } catch (err) { return say((err && err.message) || 'No pude usar el cronómetro.', { called: ctx.called }); }
};

export async function begin(subject, called = false) {
  await state.timer('start', subject);
  return say('Empiezo a contar tu estudio de ' + state.nameOf(subject) + '. ¡A darle!', { called });
}

export async function finish(called = false) {
  const saved = await state.timer('stop');
  const today = sumSeconds(totals(state.get().sessions, state.get().today, 'today'));
  return say(!saved.seconds ? 'Cronómetro detenido.'
    : 'Buen trabajo. Estudiaste ' + state.nameOf(saved.subject) + ' ' + duration(saved.seconds, { spoken: true }) + '. Hoy llevas ' + duration(today, { spoken: true }) + '.' +
      (saved.capped ? ' Dejaste el cronómetro encendido mucho rato, así que guardé el máximo de 6 horas.' : ''), { called });
}

async function start({ clean, called }) {
  const { subjects, active } = state.get();
  if (active) return say('Ya estás estudiando ' + state.nameOf(active.subject) + ' desde hace ' + duration(state.activeSeconds(), { spoken: true }) + '. Di «termina de estudiar» para guardarlo.', { called });
  const subject = findSubject(clean, subjects);
  if (!subject) {
    bus.emit('open-study', { tab: 'time', quiet: true });
    return say('¿Qué vas a estudiar? Tengo ' + joinNames(subjects) + '. Di «voy a estudiar redes».', { called });
  }
  return begin(subject, called);
}

async function report({ clean, called }) {
  const { sessions, today, subjects } = state.get();
  const scope = /\bhoy\b/.test(clean) ? 'today' : /\btotal|siempre\b/.test(clean) ? 'all' : 'week';
  const when = { today: 'hoy', week: 'esta semana', all: 'en total' }[scope];
  const subject = findSubject(clean, subjects);
  const rows = totals(sessions, today, scope).filter((r) => !subject || r.subject === subject);
  if (!rows.length) return say('Todavía no tienes tiempo de estudio' + (subject ? ' de ' + state.nameOf(subject) : '') + ' registrado ' + when + '.', { called });
  if (subject) return say('Has estudiado ' + state.nameOf(subject) + ' ' + duration(rows[0].seconds, { spoken: true }) + ' ' + when + '.', { called });
  return say('Has estudiado ' + duration(sumSeconds(rows), { spoken: true }) + ' ' + when + ': ' +
    rows.slice(0, 4).map((r) => state.nameOf(r.subject) + ', ' + duration(r.seconds, { spoken: true })).join('; ') + '.', { called });
}

function paint() {
  const a = state.get().active;
  byId('stat-study-row').hidden = !a;
  if (!a) return;
  const node = byId('stat-study');
  node.dataset.state = a.paused ? 'warn' : 'ok';
  node.textContent = state.nameOf(a.subject) + ' ' + clock(state.activeSeconds()) + (a.paused ? ' (pausa)' : '');
}

export function init() {
  registerIntent({
    id: 'study-timer-start', group: 'Estudio', title: 'Empezar a medir tu tiempo de estudio', priority: 28, maxWords: 12,
    patterns: [
      /^(?:voy a estudiar|quiero estudiar|empiezo a estudiar|empieza a estudiar|empecemos a estudiar|vamos a estudiar|a estudiar|estudiar|estudiemos|modo estudio|estoy estudiando)\b/,
      /\b(?:inicia|empieza|arranca|enciende|pon)\b.*\b(?:cronometro|temporizador)\b.*\b(?:estudio|estudiar|de|para)\b/,
    ],
    examples: ['Voy a estudiar redes', 'Modo estudio de ética'],
    run: safely(start),
  });
  const during = () => Boolean(state.get().active);
  registerIntent({
    id: 'study-timer-stop', group: 'Estudio', title: 'Terminar y guardar el tiempo de estudio', priority: 41, maxWords: 8,
    patterns: [/\b(?:termina|termine|terminar|terminamos|deja|deje|dejo|para|deten|detener|acabe|acaba|fin)\b.*\b(?:estudi\w*|cronometro)\b/],
    examples: ['Terminé de estudiar', 'Detén el cronómetro'],
    run: safely(({ called }) => finish(called)),
  });
  registerIntent({
    id: 'study-timer-pause', group: 'Estudio', title: 'Pausar o reanudar el tiempo de estudio', priority: 40, maxWords: 7, when: during,
    patterns: [/^(?:pausa|pausar|haz una pausa|pausa el (?:cronometro|estudio)|pausa de estudio|descanso)$/, /^(?:reanuda|reanudar|continua|continuar|sigue|seguimos|retoma)(?: (?:el |con el )?(?:cronometro|estudio|estudiando))?$/],
    examples: ['Pausa el cronómetro', 'Reanuda el estudio'],
    run: safely(async ({ clean, called }) => {
      const pause = /^(?:pausa|haz|descanso)/.test(clean);
      await state.timer(pause ? 'pause' : 'resume');
      return say(pause ? 'Pausa. Avísame con «reanuda el estudio».' : 'Seguimos con ' + state.nameOf(state.get().active.subject) + '.', { called });
    }),
  });
  registerIntent({
    id: 'study-time-report', group: 'Estudio', title: 'Preguntar cuánto has estudiado', priority: 42, maxWords: 12,
    patterns: [/\b(?:cuanto|cuanto tiempo|cuantas horas|cuantos minutos)\b.*\b(?:estudi\w*)\b/, /^(?:mi )?tiempo de estudio\b/],
    examples: ['Cuánto he estudiado hoy', 'Cuánto estudié redes esta semana'],
    run: safely(report),
  });
  bus.on('study-changed', paint);
  setInterval(() => { if (!document.hidden && state.get().active) paint(); }, 1000);
  state.load().catch(() => {}); // sin servidor: se reintenta al abrir el panel o dar una orden
}
