// Resumen del dia: al entrar (una vez por dia) y cuando lo pides ("que tengo hoy").
import { bus } from '../core/bus.js';
import { sleep } from '../core/dom.js';
import { say, getHistory } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as store from '../core/storage.js';
import * as state from './state.js';
import { buildReport } from './report.js';
import { dateKey, formatDayLong, formatTime, parseWhen } from './dates.js';
import { joinList, plural } from './nlu.js';

let speaking = false;
let typing = false;

// Espera a que JONY termine de saludar antes de dar el resumen.
async function waitQuiet(maxMs = 10000) {
  const started = Date.now();
  await sleep(700);
  let quiet = 0;
  while (Date.now() - started < maxMs && quiet < 2) {
    quiet = !speaking && !typing ? quiet + 1 : 0;
    await sleep(150);
  }
}

function report(missed = []) {
  const { tasks, reminders, habits } = state.get();
  return buildReport({ tasks, reminders, habits, missed, now: new Date() });
}

function missedText(missed) {
  return (missed.length === 1 ? 'Mientras no estaba se pasó un recordatorio: ' : 'Mientras no estaba se pasaron ' + missed.length + ' recordatorios: ') +
    joinList(missed.slice(0, 3).map((r) => r.text)) + '.';
}

async function onReady() {
  await waitQuiet();
  // Si ya empezaste a hablar o escribir, el resumen automatico no pisa tu conversacion (lo puedes pedir: «qué tengo hoy»).
  if (getHistory().some((h) => h.from === 'user')) return;
  try { await state.load(); } catch { return; }
  const today = dateKey(new Date());
  const missed = state.takeMissed();
  if (store.get('last-report') === today) {
    if (missed.length) say(missedText(missed));
    return;
  }
  store.set('last-report', today);
  say(report(missed));
}

async function dayList(key, called) {
  const now = new Date();
  const { tasks, reminders } = state.get();
  const dayTasks = tasks.filter((t) => !t.done && t.due === key);
  const dayReminders = reminders
    .filter((r) => !r.fired && dateKey(new Date(r.at)) === key)
    .sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const label = formatDayLong(key, now);
  if (!dayTasks.length && !dayReminders.length) return say('No tienes nada agendado para ' + label + '.', { called });
  const parts = [];
  if (dayTasks.length) parts.push('tienes ' + plural(dayTasks.length, 'tarea', 'tareas') + ': ' + joinList(dayTasks.slice(0, 4).map((t) => t.title)));
  if (dayReminders.length) parts.push((dayTasks.length ? 'y ' : 'tienes ') + plural(dayReminders.length, 'recordatorio', 'recordatorios') + ': ' + joinList(dayReminders.slice(0, 3).map((r) => r.text + ' a las ' + formatTime(new Date(r.at)))));
  return say('Para ' + label + ' ' + parts.join(' ') + '.', { called });
}

export function init() {
  bus.on('speaking', (v) => { speaking = Boolean(v); });
  bus.on('typing', (v) => { typing = Boolean(v); });
  bus.on('app-ready', onReady);

  registerIntent({
    id: 'daily-report', group: 'Agenda', title: 'Resumen del día', priority: 34, maxWords: 9,
    patterns: [
      /^que tengo (?:para )?(?:hoy|manana|pasado manana|esta semana|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|pendiente|planeado)\b/,
      /^que (?:hay|tengo) (?:en )?(?:mi )?agenda\b/,
      /^(?:mi )?agenda (?:de|para)\b/,
      /\b(?:reporte|resumen)\b.*\b(?:dia|hoy|matutino)\b/,
      /^(?:mi dia|mi resumen|reporte matutino)$/,
    ],
    examples: ['Qué tengo hoy', 'Qué tengo mañana', 'Resumen del día'],
    run: async ({ text, called }) => {
      try { await state.load(); } catch (err) { return say((err && err.message) || 'No pude leer tu agenda.', { called }); }
      const when = parseWhen(text, new Date());
      if (when.date && when.date !== dateKey(new Date())) return dayList(when.date, called);
      return say(report(), { called });
    },
  });
}
