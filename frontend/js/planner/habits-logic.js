// Calculos de habitos: rachas y progreso semanal. Funciones puras sobre claves 'YYYY-MM-DD'.
import { addDaysKey } from './dates.js';

// Dias seguidos hasta hoy; si hoy aun no lo marcaste, la racha sigue viva desde ayer.
export function computeStreak(log, todayKey) {
  const done = new Set(log);
  let cursor = done.has(todayKey) ? todayKey : addDaysKey(todayKey, -1);
  let streak = 0;
  while (done.has(cursor)) {
    streak += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return streak;
}

export function bestStreak(log) {
  const days = [...new Set(log)].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    run = prev && addDaysKey(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}

// Dias hechos en los ultimos 7 (contando hoy).
export function weekCount(log, todayKey) {
  const done = new Set(log);
  let n = 0;
  for (let i = 0; i < 7; i++) if (done.has(addDaysKey(todayKey, -i))) n += 1;
  return n;
}

// Los ultimos n dias, del mas antiguo al de hoy.
export function lastDays(log, todayKey, n = 28) {
  const done = new Set(log);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addDaysKey(todayKey, -i);
    out.push({ key, done: done.has(key) });
  }
  return out;
}
