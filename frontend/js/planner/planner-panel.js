// Panel "Mi dia": pestanas de tareas, recordatorios, habitos y calendario.
import { byId, el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as panels from '../core/panels.js';
import * as state from './state.js';
import { dateKey, describeWhen, formatDayLong } from './dates.js';

const TABS = [
  { id: 'tasks', label: 'Tareas' },
  { id: 'reminders', label: 'Recordatorios' },
  { id: 'habits', label: 'Hábitos' },
  { id: 'calendar', label: 'Calendario' },
];
const LOADERS = { habits: () => import('./habits-view.js'), calendar: () => import('./calendar-view.js') };

let current = 'tasks';
let isOpen = false;
let queued = false;
const pendingClear = new Set(); // campos que se vacian al guardar con exito

const now = () => new Date();
const errorText = (err) => (err && err.message) || 'No pude completar eso.';

// ---- Conservar lo escrito cuando la pantalla se redibuja ----
function capture(root) {
  const values = {};
  for (const n of root.querySelectorAll('input[data-key], select[data-key]')) {
    if (n.type !== 'checkbox') values[n.dataset.key] = n.value;
  }
  const a = document.activeElement;
  return { values, focus: a && root.contains(a) && a.dataset ? a.dataset.key || null : null };
}

function restore(root, snap) {
  const byKey = (k) => Array.from(root.querySelectorAll('[data-key]')).find((n) => n.dataset.key === k);
  for (const [k, v] of Object.entries(snap.values)) {
    if (pendingClear.has(k) || !v) continue;
    const n = byKey(k);
    if (n) n.value = v;
  }
  pendingClear.clear();
  if (snap.focus) { const n = byKey(snap.focus); if (n) n.focus({ preventScroll: true }); }
}

// ---- Pestana de tareas ----
function tasksView() {
  const msg = el('p', { class: 'error-text', attrs: { role: 'alert' } });
  const fail = (err) => { msg.textContent = errorText(err); };
  const input = el('input', { attrs: { type: 'text', id: 'task-input', maxlength: 200, placeholder: 'Nueva tarea, por ejemplo: entregar informe de redes', 'data-key': 'task-input' } });
  const date = el('input', { attrs: { type: 'date', id: 'task-date', 'aria-label': 'Fecha límite (opcional)', 'data-key': 'task-date' } });
  const form = el('form', {
    class: 'cmd', attrs: { autocomplete: 'off' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        const title = input.value.trim();
        if (!title) return;
        pendingClear.add('task-input'); pendingClear.add('task-date');
        try {
          await state.addTask({ title, due: date.value || null });
        } catch (err) { pendingClear.clear(); fail(err); }
      },
    },
  }, [
    el('label', { class: 'sr-only', text: 'Título de la tarea', attrs: { for: 'task-input' } }),
    input, date,
    el('button', { class: 'btn btn-primary', text: 'Agregar', attrs: { type: 'submit' } }),
  ]);

  const today = dateKey(now());
  const tasks = state.get().tasks.slice();
  const byDue = (x, y) => (x.due || '9999').localeCompare(y.due || '9999') || (x.time || '').localeCompare(y.time || '') || x.createdAt.localeCompare(y.createdAt);
  const pending = tasks.filter((t) => !t.done).sort(byDue);
  const done = tasks.filter((t) => t.done).sort((x, y) => (y.doneAt || '').localeCompare(x.doneAt || ''));

  const row = (t) => el('li', { class: 'item' }, [
    el('input', {
      attrs: { type: 'checkbox', 'aria-label': (t.done ? 'Marcar como pendiente: ' : 'Marcar como hecha: ') + t.title, 'data-key': 't-' + t.id, ...(t.done ? { checked: '' } : {}) },
      on: { change: async (e) => { try { await state.updateTask(t.id, { done: e.target.checked }); } catch (err) { fail(err); } } },
    }),
    el('span', { class: 'item-text' + (t.done ? ' done' : '') }, [
      el('span', { text: t.title }),
      t.due ? el('span', { class: 'when' + (!t.done && t.due < today ? ' late' : ''), text: (!t.done && t.due < today ? 'Atrasada · ' : '') + formatDayLong(t.due, now()) + (t.time ? ' a las ' + t.time : '') }) : null,
    ]),
    el('button', {
      class: 'btn btn-small', text: 'Borrar', attrs: { type: 'button', 'aria-label': 'Borrar tarea: ' + t.title, 'data-key': 't-del-' + t.id },
      on: { click: async () => { try { await state.removeTask(t.id); } catch (err) { fail(err); } } },
    }),
  ]);

  return [
    form, msg,
    el('section', { class: 'pf-section' }, [
      el('h3', { text: 'Pendientes (' + pending.length + ')' }),
      pending.length ? el('ul', { class: 'items' }, pending.map(row)) : el('p', { class: 'muted', text: 'No tienes tareas pendientes. Di «agrega una tarea: …».' }),
    ]),
    done.length ? el('section', { class: 'pf-section' }, [
      el('h3', { text: 'Hechas (' + done.length + ')' }),
      el('ul', { class: 'items' }, done.slice(0, 10).map(row)),
      el('button', {
        class: 'btn btn-small', text: 'Borrar las hechas', attrs: { type: 'button', 'data-key': 'tasks-clear-done' },
        on: { click: async () => { try { for (const t of done) await state.removeTask(t.id); } catch (err) { fail(err); } } },
      }),
    ]) : null,
  ];
}

// ---- Pestana de recordatorios ----
function remindersView() {
  const msg = el('p', { class: 'error-text', attrs: { role: 'alert' } });
  const fail = (err) => { msg.textContent = errorText(err); };
  const text = el('input', { attrs: { type: 'text', id: 'rem-text', maxlength: 200, placeholder: 'Recordatorio, por ejemplo: llamar a mamá', 'data-key': 'rem-text' } });
  const at = el('input', { attrs: { type: 'datetime-local', id: 'rem-at', 'aria-label': 'Fecha y hora', 'data-key': 'rem-at' } });
  const form = el('form', {
    class: 'cmd', attrs: { autocomplete: 'off' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        const t = text.value.trim();
        if (!t) return;
        const when = new Date(at.value);
        if (!at.value || Number.isNaN(when.getTime())) { msg.textContent = 'Elige la fecha y la hora del recordatorio.'; return; }
        if (when.getTime() <= Date.now()) { msg.textContent = 'Esa hora ya pasó. Elige una a futuro.'; return; }
        msg.textContent = '';
        pendingClear.add('rem-text'); pendingClear.add('rem-at');
        try {
          await state.addReminder({ text: t, at: when.toISOString() });
        } catch (err) { pendingClear.clear(); fail(err); }
      },
    },
  }, [
    el('label', { class: 'sr-only', text: 'Texto del recordatorio', attrs: { for: 'rem-text' } }),
    text, at,
    el('button', { class: 'btn btn-primary', text: 'Agregar', attrs: { type: 'submit' } }),
  ]);

  const nowMs = Date.now();
  const all = state.get().reminders.slice().sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const upcoming = all.filter((r) => !r.fired && Date.parse(r.at) > nowMs);
  const past = all.filter((r) => !upcoming.includes(r)).reverse().slice(0, 8);
  const row = (r) => el('li', { class: 'item' }, [
    el('span', { class: 'item-text' }, [el('span', { text: r.text }), el('span', { class: 'when', text: describeWhen(new Date(r.at), now()) })]),
    el('button', {
      class: 'btn btn-small', text: 'Borrar', attrs: { type: 'button', 'aria-label': 'Borrar recordatorio: ' + r.text, 'data-key': 'r-del-' + r.id },
      on: { click: async () => { try { await state.removeReminder(r.id); } catch (err) { fail(err); } } },
    }),
  ]);

  return [
    form, msg,
    el('p', { class: 'muted', text: 'Los recordatorios suenan y se dicen en voz alta mientras esta página de JONY esté abierta.' }),
    el('section', { class: 'pf-section' }, [
      el('h3', { text: 'Próximos (' + upcoming.length + ')' }),
      upcoming.length ? el('ul', { class: 'items' }, upcoming.map(row)) : el('p', { class: 'muted', text: 'No tienes recordatorios próximos. Di «recuérdame … mañana a las 5».' }),
    ]),
    past.length ? el('section', { class: 'pf-section' }, [el('h3', { text: 'Pasados' }), el('ul', { class: 'items' }, past.map(row))]) : null,
  ];
}

// ---- Panel ----
function paintTabs() {
  const bar = byId('planner-tabs');
  bar.replaceChildren(...TABS.map((t) => {
    const selected = t.id === current;
    return el('button', {
      class: 'tab', text: t.label,
      attrs: { type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-selected': String(selected), 'aria-controls': 'planner-body', tabindex: selected ? 0 : -1, 'data-key': 'tab-' + t.id },
      on: {
        click: () => setTab(t.id),
        keydown: (e) => {
          const i = TABS.findIndex((x) => x.id === t.id);
          const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
          if (next === null) return;
          e.preventDefault();
          setTab(TABS[(next + TABS.length) % TABS.length].id, true);
        },
      },
    });
  }));
}

async function renderBody() {
  const body = byId('planner-body');
  body.setAttribute('aria-labelledby', 'tab-' + current);
  const snap = capture(body);
  let nodes;
  try {
    if (current === 'tasks') nodes = tasksView();
    else if (current === 'reminders') nodes = remindersView();
    else {
      const mod = await LOADERS[current]();
      nodes = mod.render({
        state, now, rerender: schedule,
        forget: (k) => pendingClear.add(k), keep: (k) => pendingClear.delete(k),
      });
    }
  } catch (err) {
    nodes = [el('p', { class: 'error-text', attrs: { role: 'alert' }, text: 'No pude mostrar esta pestaña (' + (current === 'habits' ? 'habits-view.js' : current === 'calendar' ? 'calendar-view.js' : current) + '): ' + errorText(err) })];
  }
  body.replaceChildren(...nodes.filter(Boolean));
  restore(body, snap);
}

function schedule() {
  if (!isOpen || queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; renderBody(); });
}

function setTab(id, focusTab = false) {
  current = id;
  paintTabs();
  if (focusTab) byId('tab-' + id).focus({ preventScroll: true });
  renderBody();
}

async function open(data) {
  const called = Boolean(data && data.called);
  if (data && TABS.some((t) => t.id === data.tab)) current = data.tab;
  panels.open('panel-planner');
  isOpen = true;
  paintTabs();
  byId('planner-body').setAttribute('aria-busy', 'true');
  try {
    await state.load();
  } catch (err) {
    byId('planner-body').replaceChildren(el('p', { class: 'error-text', attrs: { role: 'alert' }, text: 'No pude cargar tu agenda: ' + errorText(err) }));
    byId('planner-body').removeAttribute('aria-busy');
    say('No pude cargar tu agenda. Revisa que el servidor esté encendido.', { called });
    return;
  }
  byId('planner-body').removeAttribute('aria-busy');
  await renderBody();
  if (data && data.say !== false) say('Aquí tienes tu agenda: ' + TABS.find((t) => t.id === current).label.toLowerCase() + '.', { called });
}

const TAB_WORDS = [[/\brecordatorios?\b/, 'reminders'], [/\bhabitos?\b/, 'habits'], [/\bcalendario\b/, 'calendar'], [/\b(tareas?|agenda)\b/, 'tasks']];

export function init() {
  bus.on('open-planner', open);
  bus.on('planner-changed', schedule);
  bus.on('panel-closed', () => { isOpen = false; });
  byId('btn-planner').addEventListener('click', () => open({ say: false }));
  registerIntent({
    id: 'planner-open', group: 'Agenda', title: 'Abrir mi agenda, tareas, hábitos o calendario', priority: 38, maxWords: 8,
    patterns: [
      /^(?:abre|abreme|muestra|muestrame|ver|ensename|ve a|ir a|llevame a)\b.*\b(?:agenda|tareas|recordatorios|habitos|calendario)\b/,
      /^(?:mi agenda|mis tareas|mis recordatorios|mis habitos|el calendario|mi calendario|calendario|agenda|lista de tareas|lista de recordatorios)$/,
    ],
    examples: ['Abre mi agenda', 'Mis tareas', 'Muéstrame el calendario'],
    run: ({ clean, called }) => {
      const tab = (TAB_WORDS.find(([re]) => re.test(clean)) || [null, 'tasks'])[1];
      return open({ tab, called });
    },
  });
}
