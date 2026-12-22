'use strict';
// Datos de estudio (backend/data/study.json): materias libres, cronometro en curso, sesiones y resultados.
const crypto = require('crypto');
const { JsonFile } = require('../planner/json-file');
const { isValidDate } = require('../planner/validate');
const { SUBJECTS } = require('./bank');
const V = require('./validate');

const MESSAGES = {
  invalid: 'Datos no válidos.',
  empty: 'Escribe el nombre de la materia.',
  full: 'Ya tienes demasiadas materias. Borra alguna primero.',
  notfound: 'Esa materia no existe.',
  busy: 'Esa materia tiene el cronómetro encendido. Detenlo primero.',
  running: 'Ya hay un cronómetro en marcha.',
  idle: 'No hay ningún cronómetro en marcha.',
};

class StudyStoreError extends Error {
  constructor(code) {
    super(MESSAGES[code] || MESSAGES.invalid);
    this.name = 'StudyStoreError';
    this.code = MESSAGES[code] ? code : 'invalid';
  }
}

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const list = (v) => (Array.isArray(v) ? v : []);
const isInstant = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const isSeconds = (n) => Number.isInteger(n) && n >= 0 && n <= V.LIMITS.maxSessionSeconds;

function defaults() {
  return { version: 1, subjects: [], active: null, sessions: [], results: [] };
}

function normalize(raw) {
  const data = defaults();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return data;
  for (const s of list(raw.subjects)) {
    const name = s && V.cleanText(s.name, V.LIMITS.subjectName);
    if (name && V.isValidId(s.id)) data.subjects.push({ id: s.id, name });
  }
  data.subjects = data.subjects.slice(0, V.LIMITS.maxCustomSubjects);
  const known = (id) => typeof id === 'string' && (SUBJECTS.some((x) => x.id === id) || V.isValidId(id));
  for (const s of list(raw.sessions)) {
    if (s && known(s.subject) && isValidDate(s.date) && isSeconds(s.seconds) && s.seconds > 0) data.sessions.push({ subject: s.subject, date: s.date, seconds: s.seconds });
  }
  data.sessions = data.sessions.slice(-V.LIMITS.maxSessions);
  for (const r of list(raw.results)) {
    if (r && known(r.subject) && V.KINDS.includes(r.kind) && isInstant(r.at) && Number.isInteger(r.total) && r.total > 0 && Number.isInteger(r.correct) && r.correct >= 0 && r.correct <= r.total) {
      data.results.push({ subject: r.subject, kind: r.kind, correct: r.correct, total: r.total, at: r.at });
    }
  }
  data.results = data.results.slice(-V.LIMITS.maxResults);
  const a = raw.active;
  if (a && known(a.subject) && isInstant(a.startedAt) && isSeconds(a.banked) && (a.runningSince === null || isInstant(a.runningSince))) {
    data.active = { subject: a.subject, startedAt: a.startedAt, banked: a.banked, runningSince: a.runningSince };
  }
  return data;
}

const allSubjects = (data) => [...SUBJECTS.map((s) => ({ ...s, custom: false })), ...data.subjects.map((s) => ({ ...s, custom: true }))];

function elapsed(active, now) {
  const running = active.runningSince ? Math.max(0, Math.floor((now - Date.parse(active.runningSince)) / 1000)) : 0;
  return active.banked + running;
}

class StudyStore {
  // clock: solo para pruebas
  constructor(file, { clock = () => Date.now() } = {}) {
    this.db = new JsonFile(file, { normalize, defaults, label: 'study.json' });
    this.clock = clock;
  }

  view(data) {
    const now = this.clock();
    return {
      subjects: allSubjects(data),
      sessions: data.sessions,
      results: data.results,
      today: dayKey(new Date(now)),
      active: data.active && {
        subject: data.active.subject,
        paused: !data.active.runningSince,
        seconds: Math.min(elapsed(data.active, now), V.LIMITS.maxSessionSeconds),
      },
    };
  }

  async read() {
    return this.view(await this.db.read());
  }

  // Cambia todo por los datos de un respaldo (ya revisados).
  replace(raw) {
    return this.db.mutate((data) => { Object.assign(data, normalize(raw)); });
  }

  async subject(id) {
    return allSubjects(await this.db.read()).find((s) => s.id === id) || null;
  }

  addSubject(rawName) {
    return this.db.mutate((data) => {
      const name = V.cleanText(rawName, V.LIMITS.subjectName);
      if (!name) throw new StudyStoreError('empty');
      const same = allSubjects(data).find((s) => V.fold(s.name) === V.fold(name));
      if (same) return { subject: same, duplicate: true };
      if (data.subjects.length >= V.LIMITS.maxCustomSubjects) throw new StudyStoreError('full');
      const subject = { id: crypto.randomUUID(), name };
      data.subjects.push(subject);
      return { subject: { ...subject, custom: true }, duplicate: false };
    });
  }

  // Borra una materia libre y su historial.
  removeSubject(id) {
    return this.db.mutate((data) => {
      if (!data.subjects.some((s) => s.id === id)) throw new StudyStoreError('notfound');
      if (data.active && data.active.subject === id) throw new StudyStoreError('busy');
      data.subjects = data.subjects.filter((s) => s.id !== id);
      data.sessions = data.sessions.filter((s) => s.subject !== id);
      data.results = data.results.filter((r) => r.subject !== id);
      return this.view(data);
    });
  }

  addResult({ subject, kind, correct, total }) {
    return this.db.mutate((data) => {
      if (!allSubjects(data).some((s) => s.id === subject)) throw new StudyStoreError('notfound');
      data.results.push({ subject, kind, correct, total, at: new Date(this.clock()).toISOString() });
      data.results = data.results.slice(-V.LIMITS.maxResults);
      return this.view(data);
    });
  }

  // -> { saved: { subject, seconds, capped } | null, state }
  timer(action, subject) {
    return this.db.mutate((data) => {
      const now = this.clock();
      const iso = new Date(now).toISOString();
      let saved = null;
      if (action === 'start') {
        if (data.active) throw new StudyStoreError('running');
        if (!allSubjects(data).some((s) => s.id === subject)) throw new StudyStoreError('notfound');
        data.active = { subject, startedAt: iso, banked: 0, runningSince: iso };
      } else {
        const a = data.active;
        if (!a) throw new StudyStoreError('idle');
        const total = elapsed(a, now);
        const seconds = Math.min(total, V.LIMITS.maxSessionSeconds);
        if (action === 'pause') {
          a.banked = seconds;
          a.runningSince = null;
        } else if (action === 'resume') {
          if (!a.runningSince) a.runningSince = iso;
        } else {
          if (action === 'stop' && seconds > 0) {
            data.sessions.push({ subject: a.subject, date: dayKey(new Date(a.startedAt)), seconds });
            data.sessions = data.sessions.slice(-V.LIMITS.maxSessions);
          }
          if (action === 'stop') saved = { subject: a.subject, seconds, capped: total > seconds };
          data.active = null;
        }
      }
      return { saved, state: this.view(data) };
    });
  }
}

module.exports = { StudyStore, StudyStoreError, normalize };
