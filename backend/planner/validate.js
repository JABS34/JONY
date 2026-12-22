'use strict';
// Validaciones y limpieza de los datos de la agenda. Todo lo que llega del navegador pasa por aqui.

const LIMITS = Object.freeze({
  titleLength: 200,
  habitNameLength: 80,
  maxTasks: 500,
  maxReminders: 200,
  maxHabits: 30,
  maxLogDays: 400,
});

const ID_RE = /^[0-9a-f-]{36}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

// 'YYYY-MM-DD' que existe de verdad en el calendario (rechaza 2026-02-31) y en un rango razonable.
function isValidDate(value) {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  if (y < 2000 || y > 2100) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function isValidTime(value) {
  return typeof value === 'string' && TIME_RE.test(value);
}

// Fecha y hora ISO que puede avisar: entre hace un ano y dentro de dos anos.
function isValidInstant(value, now = Date.now()) {
  if (typeof value !== 'string' || value.length > 40) return false;
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return false;
  return t > now - 366 * 86400000 && t < now + 731 * 86400000;
}

function isValidId(value) {
  return typeof value === 'string' && ID_RE.test(value);
}

function sortedUniqueDates(list) {
  const set = new Set();
  for (const d of Array.isArray(list) ? list : []) if (isValidDate(d)) set.add(d);
  return [...set].sort().slice(-LIMITS.maxLogDays);
}

module.exports = { LIMITS, cleanText, isValidDate, isValidTime, isValidInstant, isValidId, sortedUniqueDates };
