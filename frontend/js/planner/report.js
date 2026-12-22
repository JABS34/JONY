// Resumen del dia (reporte matutino). Funcion pura: recibe los datos y devuelve el texto que dira JONY.
import { dateKey, formatDayLong, formatTime, DAY_NAMES, MONTH_NAMES } from './dates.js';
import { computeStreak } from './habits-logic.js';
import { joinList, plural } from './nlu.js';

export const PHRASES = [
  'Un paso pequeño hoy vale más que una gran idea mañana.',
  'La constancia le gana al talento cuando el talento no es constante.',
  'Hazlo difícil primero y lo demás parecerá fácil.',
  'Cada línea de código que escribes hoy es una menos que debes mañana.',
  'No tienes que verlo todo para dar el primer paso.',
  'Lo que practicas cada día se convierte en lo que eres.',
  'Termina una cosa antes de empezar la siguiente.',
  'Descansar también es parte de avanzar.',
  'Un buen plan hoy es mejor que un plan perfecto la próxima semana.',
  'Los grandes proyectos se construyen tarea por tarea.',
  'Hoy es un buen día para dejar algo terminado.',
  'Tu yo del futuro te agradecerá lo que hagas ahora.',
];

function dayOfYear(now) {
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now - start) / 86400000);
}

export function phraseFor(now = new Date()) {
  return PHRASES[dayOfYear(now) % PHRASES.length];
}

const listUpTo = (titles, max) => {
  const shown = titles.slice(0, max);
  const extra = titles.length - shown.length;
  return joinList(extra > 0 ? [...shown, plural(extra, 'más', 'más')] : shown);
};

// missed: recordatorios que se pasaron mientras JONY estaba cerrado ([{ text }])
export function buildReport({ tasks = [], reminders = [], habits = [], missed = [], now = new Date() }) {
  const today = dateKey(now);
  const parts = ['Este es tu resumen de hoy, ' + DAY_NAMES[now.getDay()] + ' ' + now.getDate() + ' de ' + MONTH_NAMES[now.getMonth()] + '.'];

  const pending = tasks.filter((t) => !t.done);
  const dueToday = pending.filter((t) => t.due === today);
  const overdue = pending.filter((t) => t.due && t.due < today);
  const upcoming = reminders
    .filter((r) => !r.fired && Date.parse(r.at) >= now.getTime() && dateKey(new Date(r.at)) === today)
    .sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const habitsToday = habits.filter((h) => !h.log.includes(today));

  const hasAnything = dueToday.length || overdue.length || upcoming.length || missed.length || habitsToday.length;
  if (!hasAnything) {
    parts.push('Tu agenda está libre: no tienes tareas, recordatorios ni hábitos pendientes.');
  } else {
    parts.push(dueToday.length
      ? 'Tienes ' + plural(dueToday.length, 'tarea', 'tareas') + ' para hoy: ' + listUpTo(dueToday.map((t) => t.title), 3) + '.'
      : 'No tienes tareas para hoy.');
    if (overdue.length) parts.push('Además, ' + (overdue.length === 1 ? 'tienes 1 tarea atrasada' : 'tienes ' + overdue.length + ' tareas atrasadas') + ': ' + listUpTo(overdue.map((t) => t.title), 2) + '.');
    if (upcoming.length) parts.push('Recordatorios de hoy: ' + listUpTo(upcoming.map((r) => r.text + ' a las ' + formatTime(new Date(r.at))), 3) + '.');
    if (missed.length) parts.push(missed.length === 1 ? 'Mientras no estaba se pasó un recordatorio: ' : 'Mientras no estaba se pasaron ' + missed.length + ' recordatorios: ');
    if (missed.length) parts[parts.length - 1] += listUpTo(missed.map((r) => r.text), 3) + '.';
    if (habitsToday.length) parts.push('Hábitos pendientes de hoy: ' + listUpTo(habitsToday.map((h) => h.name), 3) + '.');
    const best = habits.map((h) => ({ name: h.name, streak: computeStreak(h.log, today) })).sort((x, y) => y.streak - x.streak)[0];
    if (best && best.streak >= 2) parts.push('Tu mejor racha es de ' + plural(best.streak, 'día', 'días') + ' con ' + best.name + '.');
  }
  parts.push(phraseFor(now));
  return parts.join(' ');
}

export { formatDayLong };
