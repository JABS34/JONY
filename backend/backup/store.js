'use strict';
// Respaldos de tus datos (memoria, agenda y estudio) en backend/data/respaldos/. Nunca incluyen la clave de la IA.
const fs = require('fs/promises');
const path = require('path');
const { normalize: normalizeMemory } = require('../memory/store');
const { normalize: normalizePlanner } = require('../planner/store');
const { normalize: normalizeStudy } = require('../study/store');

const MAX_FILES = 20;
const NAME = /^jony-\d{8}-\d{6}-\d{3}(?:-auto)?\.json$/;
const PARTS = { memory: normalizeMemory, planner: normalizePlanner, study: normalizeStudy };
const MESSAGES = {
  invalid: 'Ese archivo no es un respaldo de JONY o está dañado.',
  notfound: 'No encuentro ese respaldo.',
  none: 'Todavía no hay respaldos guardados.',
};

class BackupError extends Error {
  constructor(code) { super(MESSAGES[code]); this.name = 'BackupError'; this.code = code; }
}

const pad = (n, size = 2) => String(n).padStart(size, '0');
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function count(data) {
  return {
    tasks: data.planner.tasks.length, reminders: data.planner.reminders.length, habits: data.planner.habits.length,
    facts: data.memory.facts.length, sessions: data.study.sessions.length, results: data.study.results.length,
  };
}

// Forma estricta por fuera; por dentro, cada parte pasa por las mismas reglas que su archivo.
function parse(raw) {
  if (!isObject(raw) || raw.app !== 'JONY' || raw.version !== 1 || typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) throw new BackupError('invalid');
  if (Object.keys(raw).some((k) => !['app', 'version', 'createdAt', 'data'].includes(k)) || !isObject(raw.data)) throw new BackupError('invalid');
  const keys = Object.keys(raw.data);
  if (keys.length !== 3 || keys.some((k) => !Object.prototype.hasOwnProperty.call(PARTS, k) || !isObject(raw.data[k]))) throw new BackupError('invalid');
  const data = {};
  for (const [k, normalize] of Object.entries(PARTS)) data[k] = normalize(raw.data[k]);
  data.study.active = null; // un cronometro viejo no debe revivir y sumar horas
  return { app: 'JONY', version: 1, createdAt: raw.createdAt, data };
}

class BackupStore {
  // stores: { memory, planner, study }, cada uno con lectura completa y replace(). clock: solo para pruebas
  constructor(dir, stores, { clock = () => Date.now() } = {}) {
    this.dir = dir;
    this.stores = stores;
    this.clock = clock;
    this.queue = Promise.resolve();
  }

  // Un respaldo o una restauracion a la vez.
  serial(fn) {
    const run = this.queue.then(fn);
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }

  async snapshot() {
    const [memory, planner, study] = await Promise.all([this.stores.memory.read(), this.stores.planner.db.read(), this.stores.study.db.read()]);
    return parse({ app: 'JONY', version: 1, createdAt: new Date(this.clock()).toISOString(), data: { memory, planner, study } });
  }

  async names() {
    try {
      return (await fs.readdir(this.dir)).filter((n) => NAME.test(n)).sort().reverse();
    } catch (err) {
      if (err && err.code === 'ENOENT') return [];
      throw err;
    }
  }

  async write(auto) {
    const backup = await this.snapshot();
    await fs.mkdir(this.dir, { recursive: true });
    let at = this.clock();
    for (;;) {
      const d = new Date(at);
      const name = 'jony-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '-' + pad(d.getMilliseconds(), 3) + (auto ? '-auto' : '') + '.json';
      try {
        await fs.writeFile(path.join(this.dir, name), JSON.stringify(backup, null, 2), { encoding: 'utf8', flag: 'wx' });
        const all = await this.names();
        for (const old of all.slice(MAX_FILES)) await fs.unlink(path.join(this.dir, old)).catch(() => {});
        return { name, createdAt: backup.createdAt, counts: count(backup.data) };
      } catch (err) {
        if (err && err.code === 'EEXIST') { at += 1; continue; }
        throw err;
      }
    }
  }

  create() { return this.serial(() => this.write(false)); }

  async load(name) {
    if (!NAME.test(name)) throw new BackupError('notfound');
    let text;
    try {
      text = await fs.readFile(path.join(this.dir, name), 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') throw new BackupError('notfound');
      throw err;
    }
    let raw;
    try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new BackupError('invalid'); }
    return parse(raw);
  }

  async list() {
    const out = [];
    for (const name of await this.names()) {
      try {
        const b = await this.load(name);
        out.push({ name, auto: name.includes('-auto'), createdAt: b.createdAt, counts: count(b.data) });
      } catch { /* uno danado no impide ver los demas */ }
    }
    return out;
  }

  // Antes de cambiar nada guarda una copia automatica; si algo falla a medias, vuelve a como estaba.
  apply(backup) {
    return this.serial(async () => {
      const before = await this.snapshot();
      const safety = await this.write(true);
      // Los recordatorios que ya pasaron no deben sonar todos de golpe al volver.
      for (const r of backup.data.planner.reminders) if (Date.parse(r.at) <= this.clock()) r.fired = true;
      const put = async (data) => { for (const k of Object.keys(PARTS)) await this.stores[k].replace(data[k]); };
      try {
        await put(backup.data);
      } catch (err) {
        await put(before.data).catch(() => {});
        throw err;
      }
      return { restored: backup.createdAt, counts: count(backup.data), safety: safety.name };
    });
  }

  async restore(name) { return this.apply(await this.load(name)); }
  async import(raw) { return this.apply(parse(raw)); }
}

module.exports = { BackupStore, BackupError, parse, MAX_FILES };
