// Registro central de intenciones: el texto escrito y la voz usan exactamente las mismas reglas.
// Cada modulo registra aqui sus frases (con sinonimos). Los patrones se escriben contra texto
// ya normalizado: minusculas, sin acentos ni signos.
import { echoUser, say } from './assistant.js';
import { logError } from './registry.js';
import * as sound from './sound.js';

const MAX_LENGTH = 200;
const intents = [];
const ids = new Set();
let fallback = null;

// Lo que pasa cuando ninguna orden coincide (la IA se registra aqui en la Fase 3).
export function setFallback(fn) {
  fallback = typeof fn === 'function' ? fn : null;
}

export function normalize(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function registerIntent(def) {
  if (!def || typeof def.id !== 'string' || typeof def.run !== 'function') {
    throw new Error('Intención inválida: faltan id o run');
  }
  if (ids.has(def.id)) throw new Error('Intención duplicada: ' + def.id);
  const patterns = [].concat(def.patterns || []);
  if (!patterns.length || patterns.some((p) => !(p instanceof RegExp) || p.global || p.sticky)) {
    throw new Error('Intención ' + def.id + ': los patrones deben ser RegExp sin banderas g ni y');
  }
  ids.add(def.id);
  intents.push({
    id: def.id,
    group: def.group || 'General',
    title: def.title || def.id,
    patterns,
    examples: Array.isArray(def.examples) ? def.examples : [],
    priority: Number(def.priority) || 0,
    // maxWords: una orden corta es una orden; una frase larga suele ser una pregunta para la IA.
    maxWords: Number.isFinite(def.maxWords) ? def.maxWords : Infinity,
    // when(clean, source): permite activar la orden solo en ciertos momentos (por ejemplo, una confirmacion pendiente).
    when: typeof def.when === 'function' ? def.when : null,
    run: def.run,
  });
  intents.sort((a, b) => b.priority - a.priority);
}

export function matchIntent(text) {
  const clean = normalize(text);
  if (!clean) return null;
  const words = clean.split(' ').length;
  for (const intent of intents) {
    if (words > intent.maxWords) continue;
    if (intent.when && !intent.when(clean)) continue;
    for (const re of intent.patterns) {
      const match = re.exec(clean);
      if (match) return { intent, match, clean };
    }
  }
  return null;
}

export function listIntents() {
  return intents.map(({ id, group, title, examples }) => ({ id, group, title, examples }));
}

export async function dispatch(text, { source = 'text' } = {}) {
  const raw = String(text || '').trim().slice(0, MAX_LENGTH);
  if (!raw) return { handled: false };
  const called = source === 'voice';
  echoUser(raw, source);

  const found = matchIntent(raw);
  if (!found && fallback) {
    try {
      await fallback({ text: raw, clean: normalize(raw), source, called });
    } catch (err) {
      logError('fallback', err && err.message);
      say('Algo salió mal con esa pregunta.', { called });
    }
    return { handled: true, id: 'fallback' };
  }
  if (!found) {
    sound.play('error');
    say(
      called
        ? 'No te entendí. Di "Oye JONY, ayuda" para ver lo que puedo hacer.'
        : 'Todavía no entiendo eso. Escribe "ayuda" para ver lo que puedo hacer.',
      { called }
    );
    return { handled: false };
  }
  sound.play('ping');
  try {
    await found.intent.run({ text: raw, clean: found.clean, match: found.match, source, called });
  } catch (err) {
    logError('intención:' + found.intent.id, err && err.message);
    say('Algo salió mal con ese comando.', { called });
  }
  return { handled: true, id: found.intent.id };
}
