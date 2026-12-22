// Cuentas del tiempo de estudio y de los resultados. Funciones puras.
import { addDaysKey, weekdayOfKey } from '../planner/dates.js';

export const weekStart = (today) => addDaysKey(today, -((weekdayOfKey(today) + 6) % 7)); // lunes

// scope: 'today' | 'week' | 'all' -> [{ subject, seconds }] de mayor a menor
export function totals(sessions, today, scope) {
  const from = scope === 'today' ? today : scope === 'week' ? weekStart(today) : '';
  const map = new Map();
  for (const s of sessions) if (s.date >= from) map.set(s.subject, (map.get(s.subject) || 0) + s.seconds);
  return [...map].map(([subject, seconds]) => ({ subject, seconds })).sort((a, b) => b.seconds - a.seconds);
}

export const sumSeconds = (rows) => rows.reduce((t, r) => t + r.seconds, 0);

// Aciertos de los ultimos 10 intentos de cada materia, de la mas floja a la mas fuerte.
export function performance(results) {
  const map = new Map();
  for (const r of results) { if (!map.has(r.subject)) map.set(r.subject, []); map.get(r.subject).push(r); }
  return [...map].map(([subject, list]) => {
    const recent = list.slice(-10);
    const total = recent.reduce((t, r) => t + r.total, 0);
    return { subject, attempts: list.length, ratio: recent.reduce((t, r) => t + r.correct, 0) / total };
  }).sort((a, b) => a.ratio - b.ratio);
}
