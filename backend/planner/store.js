'use strict';
// Agenda de JONY (backend/data/planner.json): tareas, recordatorios y habitos.
const crypto = require('crypto');
const { JsonFile } = require('./json-file');
const V = require('./validate');

const MESSAGES = {
  invalid: 'Datos no válidos.',
  empty: 'El texto está vacío.',
  date: 'La fecha no es válida.',
  time: 'La hora no es válida.',
  instant: 'La fecha y hora del recordatorio no son válidas.',
  full: 'Ya hay demasiados elementos. Borra alguno primero.',
  notfound: 'No existe.',
};

class PlannerError extends Error {
  constructor(code) {
    super(MESSAGES[code] || MESSAGES.invalid);
    this.name = 'PlannerError';
    this.code = MESSAGES[code] ? code : 'invalid';
  }
}

function defaults() {
  return { version: 1, tasks: [], reminders: [], habits: [] };
}

function iso(value, fallback) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : fallback;
}

function normalize(raw) {
  const data = defaults();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return data;
  const now = new Date().toISOString();
  let repaired = false;
  const idOf = (value) => {
    if (V.isValidId(value)) return value;
    repaired = true;
    return crypto.randomUUID();
  };

  for (const t of Array.isArray(raw.tasks) ? raw.tasks : []) {
    if (!t || typeof t !== 'object') continue;
    const title = V.cleanText(t.title, V.LIMITS.titleLength);
    if (!title) continue;
    data.tasks.push({
      id: idOf(t.id),
      title,
      due: V.isValidDate(t.due) ? t.due : null,
      time: V.isValidTime(t.time) ? t.time : null,
      done: t.done === true,
      doneAt: t.done === true ? iso(t.doneAt, now) : null,
      createdAt: iso(t.createdAt, now),
    });
  }
  data.tasks = data.tasks.slice(0, V.LIMITS.maxTasks);

  for (const r of Array.isArray(raw.reminders) ? raw.reminders : []) {
    if (!r || typeof r !== 'object' || typeof r.at !== 'string' || !Number.isFinite(Date.parse(r.at))) continue;
    const text = V.cleanText(r.text, V.LIMITS.titleLength);
    if (!text) continue;
    data.reminders.push({
      id: idOf(r.id),
      text,
      at: new Date(Date.parse(r.at)).toISOString(),
      fired: r.fired === true,
      createdAt: iso(r.createdAt, now),
    });
  }
  data.reminders = data.reminders.slice(0, V.LIMITS.maxReminders);

  for (const h of Array.isArray(raw.habits) ? raw.habits : []) {
    if (!h || typeof h !== 'object') continue;
    const name = V.cleanText(h.name, V.LIMITS.habitNameLength);
    if (!name) continue;
    const goal = Number.isInteger(h.goal) && h.goal >= 1 && h.goal <= 7 ? h.goal : 7;
    data.habits.push({
      id: idOf(h.id),
      name,
      goal,
      log: V.sortedUniqueDates(h.log),
      createdAt: iso(h.createdAt, now),
    });
  }
  data.habits = data.habits.slice(0, V.LIMITS.maxHabits);
  if (repaired) Object.defineProperty(data, 'repaired', { value: true }); // no se guarda en el archivo
  return data;
}

class PlannerStore {
  constructor(file) {
    this.db = new JsonFile(file, { normalize, defaults, label: 'planner.json' });
  }

  read() {
    return this.db.read();
  }

  // Cambia todo por los datos de un respaldo (ya revisados).
  replace(raw) {
    return this.db.mutate((data) => { Object.assign(data, normalize(raw)); });
  }

  // ---- Tareas ----
  addTask({ title, due = null, time = null }) {
    return this.db.mutate((data) => {
      const clean = V.cleanText(title, V.LIMITS.titleLength);
      if (!clean) throw new PlannerError('empty');
      if (due !== null && !V.isValidDate(due)) throw new PlannerError('date');
      if (time !== null && !V.isValidTime(time)) throw new PlannerError('time');
      if (data.tasks.length >= V.LIMITS.maxTasks) throw new PlannerError('full');
      const now = new Date().toISOString();
      const task = { id: crypto.randomUUID(), title: clean, due, time: due ? time : null, done: false, doneAt: null, createdAt: now };
      data.tasks.push(task);
      return task;
    });
  }

  updateTask(id, patch) {
    return this.db.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id);
      if (!task) throw new PlannerError('notfound');
      if ('title' in patch) {
        const clean = V.cleanText(patch.title, V.LIMITS.titleLength);
        if (!clean) throw new PlannerError('empty');
        task.title = clean;
      }
      if ('due' in patch) {
        if (patch.due !== null && !V.isValidDate(patch.due)) throw new PlannerError('date');
        task.due = patch.due;
        if (!task.due) task.time = null;
      }
      if ('time' in patch) {
        if (patch.time !== null && !V.isValidTime(patch.time)) throw new PlannerError('time');
        task.time = task.due ? patch.time : null;
      }
      if ('done' in patch) {
        if (typeof patch.done !== 'boolean') throw new PlannerError('invalid');
        task.done = patch.done;
        task.doneAt = patch.done ? new Date().toISOString() : null;
      }
      return task;
    });
  }

  removeTask(id) {
    return this.db.mutate((data) => {
      const before = data.tasks.length;
      data.tasks = data.tasks.filter((t) => t.id !== id);
      return data.tasks.length < before;
    });
  }

  // ---- Recordatorios ----
  addReminder({ text, at }) {
    return this.db.mutate((data) => {
      const clean = V.cleanText(text, V.LIMITS.titleLength);
      if (!clean) throw new PlannerError('empty');
      if (!V.isValidInstant(at)) throw new PlannerError('instant');
      if (data.reminders.length >= V.LIMITS.maxReminders) throw new PlannerError('full');
      const reminder = {
        id: crypto.randomUUID(),
        text: clean,
        at: new Date(Date.parse(at)).toISOString(),
        fired: false,
        createdAt: new Date().toISOString(),
      };
      data.reminders.push(reminder);
      return reminder;
    });
  }

  updateReminder(id, patch) {
    return this.db.mutate((data) => {
      const reminder = data.reminders.find((r) => r.id === id);
      if (!reminder) throw new PlannerError('notfound');
      if ('text' in patch) {
        const clean = V.cleanText(patch.text, V.LIMITS.titleLength);
        if (!clean) throw new PlannerError('empty');
        reminder.text = clean;
      }
      if ('at' in patch) {
        if (!V.isValidInstant(patch.at)) throw new PlannerError('instant');
        reminder.at = new Date(Date.parse(patch.at)).toISOString();
        if (!('fired' in patch)) reminder.fired = false; // al reprogramar vuelve a sonar
      }
      if ('fired' in patch) {
        if (typeof patch.fired !== 'boolean') throw new PlannerError('invalid');
        reminder.fired = patch.fired;
      }
      return reminder;
    });
  }

  removeReminder(id) {
    return this.db.mutate((data) => {
      const before = data.reminders.length;
      data.reminders = data.reminders.filter((r) => r.id !== id);
      return data.reminders.length < before;
    });
  }

  // ---- Habitos ----
  addHabit({ name, goal = 7 }) {
    return this.db.mutate((data) => {
      const clean = V.cleanText(name, V.LIMITS.habitNameLength);
      if (!clean) throw new PlannerError('empty');
      if (!Number.isInteger(goal) || goal < 1 || goal > 7) throw new PlannerError('invalid');
      const same = data.habits.find((h) => h.name.toLowerCase() === clean.toLowerCase());
      if (same) return { habit: same, duplicate: true };
      if (data.habits.length >= V.LIMITS.maxHabits) throw new PlannerError('full');
      const habit = { id: crypto.randomUUID(), name: clean, goal, log: [], createdAt: new Date().toISOString() };
      data.habits.push(habit);
      return { habit, duplicate: false };
    });
  }

  setHabitDay(id, date, done) {
    return this.db.mutate((data) => {
      const habit = data.habits.find((h) => h.id === id);
      if (!habit) throw new PlannerError('notfound');
      if (!V.isValidDate(date)) throw new PlannerError('date');
      if (typeof done !== 'boolean') throw new PlannerError('invalid');
      const set = new Set(habit.log);
      if (done) set.add(date); else set.delete(date);
      habit.log = [...set].sort().slice(-V.LIMITS.maxLogDays);
      return habit;
    });
  }

  removeHabit(id) {
    return this.db.mutate((data) => {
      const before = data.habits.length;
      data.habits = data.habits.filter((h) => h.id !== id);
      return data.habits.length < before;
    });
  }
}

module.exports = { PlannerStore, PlannerError, normalize };
