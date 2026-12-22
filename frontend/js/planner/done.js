// "Ya hice ejercicio", "ya terminé el informe", "marca la tarea como hecha": busca entre tus tareas y hábitos.
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as state from './state.js';
import { findBest, joinList, plural } from './nlu.js';
import { dateKey } from './dates.js';
import { computeStreak } from './habits-logic.js';

const errorText = (err) => (err && err.message) || 'No pude completar eso.';
const VERB = /^\s*(?:ya\s+)?(?:hice|hize|termine|terminé|complete|completé|cumpli|cumplí|acabe|acabé|entregue|entregué|marca|marcar|tacha|tachar|completa|completar)\s+/i;

async function markDone({ text, called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const today = dateKey(new Date());
  const query = text.replace(VERB, '');
  const pendingTasks = state.get().tasks.filter((t) => !t.done);
  const habits = state.get().habits;
  const task = findBest(pendingTasks, query, (t) => t.title);
  const habit = findBest(habits, query, (h) => h.name);

  const score = (m) => (m && m.item ? m.score : 0);
  if (!score(task) && !score(habit)) {
    const amb = (task && task.ambiguous) || (habit && habit.ambiguous);
    if (amb) return say('Encontré varias coincidencias: ' + joinList(amb.map((x) => x.title || x.name)) + '. Sé más específico.', { called });
    return say('No encontré una tarea ni un hábito parecido a «' + query.trim() + '».', { called });
  }
  try {
    if (score(task) >= score(habit)) {
      await state.updateTask(task.item.id, { done: true });
      return say('Tarea completada: ' + task.item.title + '. ¡Bien hecho!', { called });
    }
    const updated = await state.setHabitDay(habit.item.id, today, true);
    const streak = computeStreak(updated.log, today);
    return say('Anotado: ' + updated.name + ' hoy. ' + (streak > 1 ? 'Llevas ' + plural(streak, 'día', 'días') + ' seguidos.' : 'Es el primer día de tu racha.'), { called });
  } catch (err) {
    return say(errorText(err), { called });
  }
}

export function init() {
  registerIntent({
    id: 'mark-done', group: 'Agenda', title: 'Marcar una tarea o hábito como hecho', priority: 34, maxWords: 12,
    patterns: [
      /^(?:ya )?(?:hice|hize|termine|complete|cumpli|acabe|entregue)\b/,
      /^(?:marca|marcar|tacha|tachar|completa|completar)\b.*\b(?:tarea|habito|hecha|hecho|completada|completado|terminada|terminado|hoy)\b/,
    ],
    examples: ['Ya hice ejercicio', 'Ya terminé el informe de redes', 'Marca como hecha la tarea de comprar pan'],
    run: markDone,
  });
}
