// Ordenes de tareas: agregar, listar, borrar. Se dicen o se escriben igual.
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as state from './state.js';
import { TASK_PREFIX, extractTitle, findBest, joinList, plural } from './nlu.js';
import { dateKey, formatDayLong, formatTime, resolveInstant, addDaysKey } from './dates.js';

const errorText = (err) => (err && err.message) || 'No pude completar eso.';

export function describeTask(t, now = new Date()) {
  return t.title + (t.due ? ' (' + formatDayLong(t.due, now) + (t.time ? ' a las ' + t.time : '') + ')' : '');
}

async function addFromText({ text, called }) {
  const now = new Date();
  const { title, when } = extractTitle(text, TASK_PREFIX, now);
  if (!title) return say('¿Qué tarea quieres agregar? Por ejemplo: «agrega una tarea: entregar el informe mañana».', { called });

  let due = when.date;
  let time = when.time;
  if (when.inMinutes !== null || (!due && (time || when.periodDefault))) {
    const { at } = resolveInstant(when, now);
    if (at) { due = dateKey(at); time = formatTime(at); }
  }
  if (due && due < dateKey(now)) return say('Esa fecha ya pasó. Dime una fecha de hoy en adelante.', { called });
  try {
    await state.addTask({ title, due, time });
  } catch (err) {
    return say(errorText(err), { called });
  }
  return say('Listo, agregué la tarea «' + title + '»' + (due ? ' para ' + formatDayLong(due, now) + (time ? ' a las ' + time : '') : '') + '.', { called });
}

async function list({ clean, called }) {
  const now = new Date();
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const today = dateKey(now);
  const pending = state.get().tasks.filter((t) => !t.done);
  let scope = pending;
  let label = 'pendientes';
  if (/\bmanana\b/.test(clean)) { scope = pending.filter((t) => t.due === addDaysKey(today, 1)); label = 'para mañana'; }
  else if (/\bhoy\b/.test(clean)) { scope = pending.filter((t) => t.due === today); label = 'para hoy'; }
  else if (/\batrasadas?\b/.test(clean)) { scope = pending.filter((t) => t.due && t.due < today); label = 'atrasadas'; }
  if (!scope.length) return say('No tienes tareas ' + label + '.', { called });
  const shown = scope.slice(0, 5).map((t) => describeTask(t, now));
  const extra = scope.length - shown.length;
  return say('Tienes ' + plural(scope.length, 'tarea', 'tareas') + ' ' + label + ': ' + joinList(extra > 0 ? [...shown, extra + ' más'] : shown) + '.', { called });
}

async function remove({ text, called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const query = text.replace(/^\s*\S+\s+/, ''); // sin el verbo
  const found = findBest(state.get().tasks, query, (t) => t.title);
  if (!found) return say('No encontré esa tarea. Prueba con otras palabras del título.', { called });
  if (found.ambiguous) return say('Encontré varias tareas parecidas: ' + joinList(found.ambiguous.map((t) => t.title)) + '. Sé más específico.', { called });
  try {
    await state.removeTask(found.item.id);
  } catch (err) {
    return say(errorText(err), { called });
  }
  return say('Listo, borré la tarea «' + found.item.title + '».', { called });
}

async function clearDone({ called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const done = state.get().tasks.filter((t) => t.done);
  if (!done.length) return say('No hay tareas hechas que borrar.', { called });
  try {
    for (const t of done) await state.removeTask(t.id);
  } catch (err) {
    return say(errorText(err), { called });
  }
  return say('Borré ' + plural(done.length, 'tarea hecha', 'tareas hechas') + '.', { called });
}

export function init() {
  registerIntent({
    id: 'task-add', group: 'Agenda', title: 'Agregar una tarea', priority: 36, maxWords: 20,
    patterns: [/^(?:agrega|agregame|anade|anademe|crea|creame|apunta|apuntame|anota|anotame|pon|ponme)\b.*\btarea\b/, /^nueva tarea\b/],
    examples: ['Agrégame una tarea: entregar el informe mañana', 'Nueva tarea: estudiar redes el viernes'],
    run: addFromText,
  });
  registerIntent({
    id: 'task-clear-done', group: 'Agenda', title: 'Borrar las tareas hechas', priority: 37, maxWords: 8,
    patterns: [/^(?:borra|elimina|limpia|quita)\b.*\btareas (?:hechas|completadas|terminadas)\b/],
    examples: ['Borra las tareas hechas'],
    run: clearDone,
  });
  registerIntent({
    id: 'task-remove', group: 'Agenda', title: 'Borrar una tarea', priority: 35, maxWords: 14,
    patterns: [/^(?:borra|elimina|quita|cancela|suprime)\b.*\btarea\b/],
    examples: ['Borra la tarea de comprar pan'],
    run: remove,
  });
  registerIntent({
    id: 'task-list', group: 'Agenda', title: 'Preguntar por mis tareas', priority: 33, maxWords: 9,
    patterns: [/\b(?:que tareas tengo|cuantas tareas tengo|tareas (?:pendientes|de hoy|para hoy|de manana|para manana|atrasadas)|tareas que tengo)\b/],
    examples: ['Qué tareas tengo para hoy', 'Tareas pendientes'],
    run: list,
  });
  bus.on('task-open', () => bus.emit('open-planner', { tab: 'tasks' }));
}
