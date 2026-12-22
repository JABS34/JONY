'use strict';
// Reglas del modo estudio. El banco local y lo que genera la IA pasan por las MISMAS validaciones.
const { cleanText, isValidId } = require('../planner/validate');

const LIMITS = Object.freeze({
  subjectName: 60, maxCustomSubjects: 20, topic: 80,
  question: 300, option: 160, why: 400, front: 200, back: 400,
  minCount: 3, maxCount: 15, defaultCount: 5,
  maxSessions: 1000, maxResults: 500, maxSessionSeconds: 6 * 3600,
});
const KINDS = ['quiz', 'cards'];

const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const onlyKeys = (obj, keys) => Object.keys(obj).length === keys.length && keys.every((k) => k in obj);

// Texto de una sola linea que cabe completo: si se pasa del limite se rechaza (no se corta a la mitad).
function exactText(value, max) {
  if (typeof value !== 'string') return '';
  const clean = cleanText(value, max + 1);
  return clean.length <= max ? clean : '';
}

function quizItem(raw) {
  if (!isObject(raw) || !onlyKeys(raw, ['question', 'options', 'answer', 'why'])) return null;
  const question = exactText(raw.question, LIMITS.question);
  const why = exactText(raw.why, LIMITS.why);
  if (!question || !why || !Array.isArray(raw.options) || raw.options.length !== 4) return null;
  const options = raw.options.map((o) => exactText(o, LIMITS.option));
  if (options.some((o) => !o) || new Set(options.map(fold)).size !== 4) return null;
  if (!Number.isInteger(raw.answer) || raw.answer < 0 || raw.answer > 3) return null;
  return { question, options, answer: raw.answer, why };
}

function cardItem(raw) {
  if (!isObject(raw) || !onlyKeys(raw, ['front', 'back'])) return null;
  const front = exactText(raw.front, LIMITS.front);
  const back = exactText(raw.back, LIMITS.back);
  return front && back ? { front, back } : null;
}

// { items: [...] } exacto. Un solo elemento malo invalida todo el lote: mejor el banco que una pregunta rota.
function validateBatch(raw, kind, count) {
  if (!isObject(raw) || !onlyKeys(raw, ['items']) || !Array.isArray(raw.items)) return null;
  if (raw.items.length < count || raw.items.length > LIMITS.maxCount) return null;
  const items = raw.items.map(kind === 'quiz' ? quizItem : cardItem);
  if (items.some((i) => !i)) return null;
  if (new Set(items.map((i) => fold(i.question || i.front))).size !== items.length) return null;
  return items.slice(0, count);
}

function isValidCount(n) {
  return Number.isInteger(n) && n >= LIMITS.minCount && n <= LIMITS.maxCount;
}

module.exports = { LIMITS, KINDS, cleanText, exactText, isValidId, fold, quizItem, cardItem, validateBatch, isValidCount };
