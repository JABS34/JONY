// Ordenes de habitos: crear, ver como van y borrar. Marcar uno como hecho esta en done.js.
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as state from './state.js';
import { extractHabit, findBest, joinList, plural } from './nlu.js';
import { dateKey } from './dates.js';
import { computeStreak, weekCount } from './habits-logic.js';

const errorText = (err) => (err && err.message) || 'No pude completar eso.';

async function add({ text, called }) {
  const { name, goal } = extractHabit(text);
  if (!name) return say('¿Qué hábito quieres crear? Por ejemplo: «crea un hábito de leer 3 veces por semana».', { called });
  try {
    const { habit, duplicate } = await state.addHabit({ name, goal });
    if (duplicate) return say('Ya tienes el hábito «' + habit.name + '».', { called });
    return say('Listo, creé el hábito «' + habit.name + '» con meta de ' + plural(goal, 'día', 'días') + ' por semana. Cuando lo hagas, dime «ya hice ' + habit.name.toLowerCase() + '».', { called });
  } catch (err) {
    return say(errorText(err), { called });
  }
}

async function status({ called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const habits = state.get().habits;
  if (!habits.length) return say('Todavía no tienes hábitos. Di «crea un hábito de leer» para empezar.', { called });
  const today = dateKey(new Date());
  const lines = habits.slice(0, 4).map((h) => {
    const streak = computeStreak(h.log, today);
    return h.name + ': ' + (streak ? 'racha de ' + plural(streak, 'día', 'días') : 'sin racha') + ', ' + weekCount(h.log, today) + ' de ' + h.goal + ' esta semana' + (h.log.includes(today) ? ', hecho hoy' : '');
  });
  return say(lines.join('. ') + '.', { called });
}

async function remove({ text, called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const found = findBest(state.get().habits, text.replace(/^\s*\S+\s+/, ''), (h) => h.name);
  if (!found) return say('No encontré ese hábito.', { called });
  if (found.ambiguous) return say('Encontré varios hábitos parecidos: ' + joinList(found.ambiguous.map((h) => h.name)) + '. Sé más específico.', { called });
  try {
    await state.removeHabit(found.item.id);
  } catch (err) {
    return say(errorText(err), { called });
  }
  return say('Listo, borré el hábito «' + found.item.name + '».', { called });
}

export function init() {
  registerIntent({
    id: 'habit-add', group: 'Agenda', title: 'Crear un hábito', priority: 36, maxWords: 16,
    patterns: [/^(?:nuevo|crea|creame|agrega|agregame|anade|anademe|empieza|quiero|crear|iniciar)\b.*\bhabito\b/],
    examples: ['Crea un hábito de leer', 'Nuevo hábito: hacer ejercicio 4 veces por semana'],
    run: add,
  });
  registerIntent({
    id: 'habit-remove', group: 'Agenda', title: 'Borrar un hábito', priority: 35, maxWords: 12,
    patterns: [/^(?:borra|elimina|quita|suprime)\b.*\bhabito\b/],
    examples: ['Elimina el hábito de leer'],
    run: remove,
  });
  registerIntent({
    id: 'habit-status', group: 'Agenda', title: 'Cómo van mis hábitos y rachas', priority: 33, maxWords: 9,
    patterns: [/\b(?:como van mis habitos|que habitos tengo|mis rachas|mi racha|habitos de hoy)\b/],
    examples: ['Cómo van mis hábitos', 'Mi racha'],
    run: status,
  });
}
