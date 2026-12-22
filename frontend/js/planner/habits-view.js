// Pestana "Habitos": rachas, progreso de la semana y tira de los ultimos 28 dias.
import { el } from '../core/dom.js';
import { dateKey } from './dates.js';
import { bestStreak, computeStreak, lastDays, weekCount } from './habits-logic.js';
import { plural } from './nlu.js';

export function render({ state, now, forget, keep }) {
  const today = dateKey(now());
  const msg = el('p', { class: 'error-text', attrs: { role: 'alert' } });
  const fail = (err) => { msg.textContent = (err && err.message) || 'No pude completar eso.'; };

  const cards = state.get().habits.map((h) => {
    const streak = computeStreak(h.log, today);
    const week = weekCount(h.log, today);
    const strip = lastDays(h.log, today, 28);
    const doneToday = h.log.includes(today);
    const fill = el('span', { class: 'fill' });
    fill.style.width = Math.min(100, Math.round((week / h.goal) * 100)) + '%';
    return el('article', { class: 'card habit' }, [
      el('div', { class: 'habit-head' }, [
        el('h4', { text: h.name }),
        el('span', { class: 'badge ' + (streak ? 'ok' : 'warn'), text: 'Racha: ' + plural(streak, 'día', 'días') }),
      ]),
      el('p', { class: 'muted', text: 'Esta semana: ' + week + ' de ' + h.goal + ' · Mejor racha: ' + plural(bestStreak(h.log), 'día', 'días') }),
      el('div', { class: 'progress', attrs: { role: 'progressbar', 'aria-label': 'Progreso semanal de ' + h.name, 'aria-valuemin': 0, 'aria-valuemax': h.goal, 'aria-valuenow': Math.min(week, h.goal) } }, fill),
      el('div', { class: 'strip', attrs: { role: 'img', 'aria-label': 'Últimos 28 días: ' + strip.filter((d) => d.done).length + ' hechos' } },
        strip.map((d) => el('span', { class: 'day' + (d.done ? ' done' : '') + (d.key === today ? ' today' : ''), attrs: { title: d.key } }))),
      el('div', { class: 'row-actions' }, [
        el('button', {
          class: 'btn btn-small' + (doneToday ? '' : ' btn-primary'), text: doneToday ? 'Desmarcar hoy' : 'Marcar hoy',
          attrs: { type: 'button', 'aria-pressed': String(doneToday), 'data-key': 'h-day-' + h.id },
          on: { click: async () => { try { await state.setHabitDay(h.id, today, !doneToday); } catch (err) { fail(err); } } },
        }),
        el('button', {
          class: 'btn btn-small', text: 'Borrar', attrs: { type: 'button', 'aria-label': 'Borrar hábito: ' + h.name, 'data-key': 'h-del-' + h.id },
          on: { click: async () => { try { await state.removeHabit(h.id); } catch (err) { fail(err); } } },
        }),
      ]),
    ]);
  });

  const input = el('input', { attrs: { type: 'text', id: 'habit-input', maxlength: 80, placeholder: 'Nuevo hábito, por ejemplo: leer 20 minutos', 'data-key': 'habit-input' } });
  const goal = el('select', { attrs: { id: 'habit-goal', 'data-key': 'habit-goal', 'aria-label': 'Meta semanal' } },
    [7, 6, 5, 4, 3, 2, 1].map((n) => el('option', { text: n === 7 ? 'Todos los días' : n + (n === 1 ? ' día por semana' : ' días por semana'), attrs: { value: n } })));
  const form = el('form', {
    class: 'cmd', attrs: { autocomplete: 'off' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        const name = input.value.trim();
        if (!name) return;
        forget('habit-input');
        try {
          const { duplicate } = await state.addHabit({ name, goal: Number(goal.value) });
          if (duplicate) msg.textContent = 'Ya tienes ese hábito.';
        } catch (err) { keep('habit-input'); fail(err); }
      },
    },
  }, [
    el('label', { class: 'sr-only', text: 'Nombre del hábito', attrs: { for: 'habit-input' } }),
    input, goal,
    el('button', { class: 'btn btn-primary', text: 'Crear', attrs: { type: 'submit' } }),
  ]);

  return [
    form, msg,
    ...(cards.length ? cards : [el('p', { class: 'muted', text: 'Todavía no tienes hábitos. Crea uno aquí o di «crea un hábito de leer».' })]),
  ];
}
