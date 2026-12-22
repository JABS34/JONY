'use strict';
// Memoria de JONY en un archivo JSON (backend/data/memory.json): recuerdos, conversacion reciente y ajustes.
// Escritura atomica (archivo temporal + rename) y siempre en serie, para no corromper datos.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { DEFAULT_PERSONALITY, isValidPersonality } = require('../ai/personalities');

const LIMITS = Object.freeze({
  factLength: 300,       // caracteres por recuerdo
  maxFacts: 100,         // recuerdos guardados
  maxConversation: 40,   // mensajes de conversacion guardados (20 intercambios; siempre par)
  messageLength: 6000,   // caracteres por mensaje guardado
});

const MESSAGES = {
  empty: 'El recuerdo está vacío.',
  sensitive: 'No guardo contraseñas, claves, números de tarjeta ni de documentos.',
  full: 'Ya recuerdo demasiadas cosas (máximo ' + LIMITS.maxFacts + '). Olvida alguna primero.',
  invalid: 'Ajuste no válido.',
};

class MemoryError extends Error {
  constructor(code) {
    super(MESSAGES[code] || MESSAGES.invalid);
    this.name = 'MemoryError';
    this.code = MESSAGES[code] ? code : 'invalid';
  }
}

// Datos que JONY nunca guarda, aunque se lo pidas.
const SENSITIVE = [
  /contrase(?:ñ|n)a|\bpassword\b|\bpasswd\b|\bpin\b|c[oó]digo secreto|clave (?:secreta|privada|de acceso|de la tarjeta)|\bsecret key\b/i,
  /\b(?:\d[ -]?){13,19}\b/,                                   // numero de tarjeta
  /\bsk-[a-z0-9_-]{16,}/i,                                    // claves de API
  /\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{20,}|\bxox[baprs]-[A-Za-z0-9-]{10,}|\bBearer\s+[A-Za-z0-9._-]{20,}/i,
  /\b(?:c[eé]dula|pasaporte|dni|ssn|seguro social|iban|cuenta bancaria)\b[^.]{0,20}\d{6,}/i,
];

function clean(value) {
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function key(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function defaults() {
  return { version: 1, settings: { personality: DEFAULT_PERSONALITY, ai: true }, facts: [], conversation: [] };
}

// Deja la conversacion alternada (usuario, asistente, ...), empezando por el usuario y con el limite aplicado.
function sanitizeConversation(list) {
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string' || !m.content.trim()) continue;
    const expected = out.length && out[out.length - 1].role === 'user' ? 'assistant' : 'user';
    if (m.role !== expected) continue;
    out.push({ role: m.role, content: m.content.slice(0, LIMITS.messageLength), at: typeof m.at === 'string' ? m.at : new Date().toISOString() });
  }
  const tail = out.slice(-LIMITS.maxConversation);
  while (tail.length && tail[0].role !== 'user') tail.shift();
  return tail;
}

function normalize(raw) {
  const data = defaults();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return data;
  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  if (isValidPersonality(settings.personality)) data.settings.personality = settings.personality;
  if (typeof settings.ai === 'boolean') data.settings.ai = settings.ai;
  for (const f of Array.isArray(raw.facts) ? raw.facts : []) {
    if (!f || typeof f.text !== 'string') continue;
    const text = clean(f.text).slice(0, LIMITS.factLength).trim();
    if (!text) continue;
    data.facts.push({
      id: typeof f.id === 'string' && /^[0-9a-f-]{36}$/.test(f.id) ? f.id : crypto.randomUUID(),
      text,
      at: typeof f.at === 'string' ? f.at : new Date().toISOString(),
    });
  }
  data.facts = data.facts.slice(0, LIMITS.maxFacts);
  data.conversation = sanitizeConversation(raw.conversation);
  return data;
}

class MemoryStore {
  constructor(file) {
    this.file = file;
    this.queue = Promise.resolve();
  }

  async read() {
    await this.queue;
    return this.load();
  }

  async load() {
    let text;
    try {
      text = await fs.readFile(this.file, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') return defaults();
      throw err;
    }
    try {
      return normalize(JSON.parse(text.replace(/^\uFEFF/, '')));
    } catch {
      // Archivo danado: se guarda una copia para no perder nada y se empieza limpio.
      const dir = path.dirname(this.file);
      const ext = path.extname(this.file);
      const backup = path.join(dir, path.basename(this.file, ext) + '.danado-' + Date.now() + ext);
      console.warn('memory.json estaba danado; se guardo una copia en ' + backup);
      try { await fs.rename(this.file, backup); } catch { /* sin permisos: se ignora */ }
      return defaults();
    }
  }

  async save(data) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.' + process.pid + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await fs.rename(tmp, this.file);
          return;
        } catch (err) {
          // En Windows un antivirus puede bloquear el archivo un instante.
          if (attempt < 4 && err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
            await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      try { await fs.unlink(tmp); } catch { /* ya no esta */ }
      throw err;
    }
  }

  // Todas las escrituras pasan por una sola cola: leer, cambiar y guardar sin pisarse.
  mutate(fn) {
    const run = this.queue.then(async () => {
      const data = await this.load();
      const result = await fn(data);
      await this.save(data);
      return result;
    });
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }

  // Cambia todo por los datos de un respaldo (ya revisados).
  replace(raw) {
    return this.mutate((data) => { Object.assign(data, normalize(raw)); });
  }

  addFact(rawText) {
    return this.mutate((data) => {
      if (typeof rawText !== 'string') throw new MemoryError('invalid');
      const cleaned = clean(rawText);
      if (!cleaned) throw new MemoryError('empty');
      if (SENSITIVE.some((re) => re.test(cleaned))) throw new MemoryError('sensitive');
      const text = cleaned.slice(0, LIMITS.factLength).trim();
      const existing = data.facts.find((f) => key(f.text) === key(text));
      if (existing) return { fact: existing, duplicate: true };
      if (data.facts.length >= LIMITS.maxFacts) throw new MemoryError('full');
      const fact = { id: crypto.randomUUID(), text, at: new Date().toISOString() };
      data.facts.push(fact);
      return { fact, duplicate: false };
    });
  }

  removeFact(id) {
    return this.mutate((data) => {
      const before = data.facts.length;
      data.facts = data.facts.filter((f) => f.id !== id);
      return data.facts.length < before;
    });
  }

  appendConversation(userText, assistantText) {
    return this.mutate((data) => {
      const at = new Date().toISOString();
      data.conversation = sanitizeConversation([
        ...data.conversation,
        { role: 'user', content: String(userText), at },
        { role: 'assistant', content: String(assistantText), at },
      ]);
    });
  }

  clearConversation() {
    return this.mutate((data) => { data.conversation = []; });
  }

  // Borra recuerdos y conversacion; conserva los ajustes (personalidad, IA activada).
  clearAll() {
    return this.mutate((data) => { data.facts = []; data.conversation = []; });
  }

  setSettings(patch) {
    return this.mutate((data) => {
      if (!patch || typeof patch !== 'object') throw new MemoryError('invalid');
      if ('personality' in patch) {
        if (!isValidPersonality(patch.personality)) throw new MemoryError('invalid');
        data.settings.personality = patch.personality;
      }
      if ('ai' in patch) {
        if (typeof patch.ai !== 'boolean') throw new MemoryError('invalid');
        data.settings.ai = patch.ai;
      }
      return data.settings;
    });
  }
}

module.exports = { MemoryStore, MemoryError, LIMITS, normalize };
