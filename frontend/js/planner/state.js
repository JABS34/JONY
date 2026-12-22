// Estado compartido de la agenda: carga desde el servidor y avisa a la interfaz cuando algo cambia.
import * as api from '../core/api.js';
import { bus } from '../core/bus.js';

let data = { tasks: [], reminders: [], habits: [] };
let loaded = false;
let loading = null;
let missed = []; // recordatorios que se pasaron mientras JONY estaba cerrado

const list = (v) => (Array.isArray(v) ? v : []);
const changed = () => bus.emit('planner-changed');

export function get() {
  return data;
}

export function isLoaded() {
  return loaded;
}

export function load(force = false) {
  if (loaded && !force) return Promise.resolve(data);
  if (!loading) {
    loading = api.get('/api/planner')
      .then((json) => {
        data = { tasks: list(json && json.tasks), reminders: list(json && json.reminders), habits: list(json && json.habits) };
        loaded = true;
        changed();
        return data;
      })
      .finally(() => { loading = null; });
  }
  return loading;
}

bus.on('data-restored', () => load(true).catch(() => {}));

export function setMissed(list_) {
  missed = list(list_);
}

export function takeMissed() {
  const out = missed;
  missed = [];
  return out;
}

const replace = (arr, item) => { const i = arr.findIndex((x) => x.id === item.id); if (i >= 0) arr[i] = item; else arr.push(item); };

// ---- Tareas ----
export async function addTask({ title, due, time }) {
  const body = { title };
  if (due) body.due = due;
  if (due && time) body.time = time;
  const { task } = await api.send('POST', '/api/tasks', body);
  replace(data.tasks, task);
  changed();
  return task;
}

export async function updateTask(id, patch) {
  const { task } = await api.send('PUT', '/api/tasks/' + id, patch);
  replace(data.tasks, task);
  changed();
  return task;
}

export async function removeTask(id) {
  await api.send('DELETE', '/api/tasks/' + id);
  data.tasks = data.tasks.filter((t) => t.id !== id);
  changed();
}

// ---- Recordatorios ----
export async function addReminder({ text, at }) {
  const { reminder } = await api.send('POST', '/api/reminders', { text, at });
  replace(data.reminders, reminder);
  changed();
  return reminder;
}

export async function updateReminder(id, patch) {
  const { reminder } = await api.send('PUT', '/api/reminders/' + id, patch);
  replace(data.reminders, reminder);
  changed();
  return reminder;
}

export async function removeReminder(id) {
  await api.send('DELETE', '/api/reminders/' + id);
  data.reminders = data.reminders.filter((r) => r.id !== id);
  changed();
}

// ---- Habitos ----
export async function addHabit({ name, goal }) {
  const res = await api.send('POST', '/api/habits', { name, goal });
  replace(data.habits, res.habit);
  changed();
  return res;
}

export async function setHabitDay(id, date, done) {
  const { habit } = await api.send('PUT', '/api/habits/' + id + '/days', { date, done });
  replace(data.habits, habit);
  changed();
  return habit;
}

export async function removeHabit(id) {
  await api.send('DELETE', '/api/habits/' + id);
  data.habits = data.habits.filter((h) => h.id !== id);
  changed();
}
