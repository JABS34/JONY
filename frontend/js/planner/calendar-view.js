// Pestana "Calendario": mes con marcas de tareas y recordatorios, y el detalle del dia elegido.
import { el } from '../core/dom.js';
import { MONTH_NAMES, addDaysKey, dateKey, daysInMonth, formatDayLong, formatTime, weekdayOfKey } from './dates.js';
import { plural } from './nlu.js';

let view = null;       // { y, m } mes mostrado
let selected = null;   // 'YYYY-MM-DD'
const pad = (n) => String(n).padStart(2, '0');
const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function render({ state, now, rerender }) {
  const today = dateKey(now());
  if (!view) { const [y, m] = today.split('-').map(Number); view = { y, m }; }
  if (!selected) selected = today;

  const { tasks, reminders } = state.get();
  const tasksOn = (key) => tasks.filter((t) => t.due === key);
  const remindersOn = (key) => reminders.filter((r) => dateKey(new Date(r.at)) === key);

  const go = (delta) => {
    let { y, m } = view;
    m += delta;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    view = { y, m };
    rerender();
  };

  const nav = el('div', { class: 'cal-nav' }, [
    el('button', { class: 'btn btn-small', text: '‹ Anterior', attrs: { type: 'button', 'aria-label': 'Mes anterior', 'data-key': 'cal-prev' }, on: { click: () => go(-1) } }),
    el('h3', { class: 'cal-title', text: MONTH_NAMES[view.m - 1] + ' ' + view.y, attrs: { 'aria-live': 'polite' } }),
    el('button', { class: 'btn btn-small', text: 'Siguiente ›', attrs: { type: 'button', 'aria-label': 'Mes siguiente', 'data-key': 'cal-next' }, on: { click: () => go(1) } }),
    el('button', {
      class: 'btn btn-small', text: 'Hoy', attrs: { type: 'button', 'data-key': 'cal-today' },
      on: { click: () => { const [y, m] = today.split('-').map(Number); view = { y, m }; selected = today; rerender(); } },
    }),
  ]);

  // Cuadricula: semanas que empiezan en lunes
  const first = view.y + '-' + pad(view.m) + '-01';
  const offset = (weekdayOfKey(first) + 6) % 7;
  const total = daysInMonth(view.y, view.m);
  const rows = [];
  let day = 1 - offset;
  while (day <= total) {
    const cells = [];
    for (let i = 0; i < 7; i++, day++) {
      if (day < 1 || day > total) { cells.push(el('td', { class: 'empty' })); continue; }
      const key = view.y + '-' + pad(view.m) + '-' + pad(day);
      const nt = tasksOn(key).filter((t) => !t.done).length;
      const nr = remindersOn(key).length;
      const label = day + ' de ' + MONTH_NAMES[view.m - 1] + (nt || nr ? ': ' + [nt ? plural(nt, 'tarea', 'tareas') : '', nr ? plural(nr, 'recordatorio', 'recordatorios') : ''].filter(Boolean).join(', ') : '');
      cells.push(el('td', {}, el('button', {
        class: 'cal-day' + (key === today ? ' today' : '') + (key === selected ? ' selected' : ''),
        attrs: { type: 'button', 'aria-label': label, 'aria-pressed': String(key === selected), 'data-key': 'cal-' + key },
        on: { click: () => { selected = key; rerender(); } },
      }, [
        el('span', { class: 'num', text: day }),
        el('span', { class: 'dots', attrs: { 'aria-hidden': 'true' } }, [nt ? el('span', { class: 'dot task' }) : null, nr ? el('span', { class: 'dot rem' }) : null]),
      ])));
    }
    rows.push(el('tr', {}, cells));
  }
  const table = el('table', { class: 'cal', attrs: { 'aria-label': 'Calendario de ' + MONTH_NAMES[view.m - 1] } }, [
    el('thead', {}, el('tr', {}, WEEK.map((d) => el('th', { text: d, attrs: { scope: 'col' } })))),
    el('tbody', {}, rows),
  ]);

  // Detalle del dia elegido
  const dayTasks = tasksOn(selected);
  const dayReminders = remindersOn(selected).sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const detail = el('section', { class: 'pf-section' }, [
    el('h3', { text: formatDayLong(selected, now()).replace(/^./, (c) => c.toUpperCase()) }),
    ...(dayTasks.length || dayReminders.length ? [
      el('ul', { class: 'items' }, [
        ...dayTasks.map((t) => el('li', {}, [el('span', { class: 'tag', text: 'Tarea' }), el('span', { class: t.done ? 'item-text done' : 'item-text', text: t.title + (t.time ? ' · ' + t.time : '') })])),
        ...dayReminders.map((r) => el('li', {}, [el('span', { class: 'tag rem', text: 'Aviso' }), el('span', { class: 'item-text', text: r.text + ' · ' + formatTime(new Date(r.at)) })])),
      ]),
    ] : [el('p', { class: 'muted', text: 'No hay nada agendado para este día.' })]),
  ]);

  return [nav, table, detail];
}

export function _reset() { view = null; selected = null; }
export { addDaysKey };
