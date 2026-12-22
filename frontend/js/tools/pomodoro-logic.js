// Pomodoro: fases y tiempos. Funciones puras; el reloj llega como parametro.
export const DEFAULTS = Object.freeze({ work: 25, short: 5, long: 15, rounds: 4 });
export const LIMITS = Object.freeze({ work: [1, 180], short: [1, 60], long: [1, 120], rounds: [1, 10] });
export const PHASES = { work: 'Concentración', short: 'Descanso corto', long: 'Descanso largo' };

export function cleanSettings(raw) {
  const out = {};
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    const n = Number(raw && raw[k]);
    out[k] = Number.isInteger(n) && n >= min && n <= max ? n : DEFAULTS[k];
  }
  return out;
}

export const idle = (settings = DEFAULTS) => ({ status: 'idle', phase: 'work', round: 1, done: 0, endsAt: 0, left: settings.work * 60000, settings: cleanSettings(settings) });
const total = (s, phase = s.phase) => s.settings[phase] * 60000;
export const remaining = (s, now) => (s.status === 'running' ? Math.max(0, s.endsAt - now) : s.left);
export const progress = (s, now) => 1 - remaining(s, now) / total(s);

export function start(settings, now) {
  const s = idle(cleanSettings(settings));
  return { ...s, status: 'running', endsAt: now + total(s) };
}
export const pause = (s, now) => (s.status === 'running' ? { ...s, status: 'paused', left: remaining(s, now) } : s);
export const resume = (s, now) => (s.status === 'paused' ? { ...s, status: 'running', endsAt: now + s.left } : s);

// Pasa a la fase siguiente. counted: el bloque de trabajo se completo (saltarlo no cuenta).
export function advance(s, now, { counted = true } = {}) {
  let { round, done } = s;
  let phase;
  if (s.phase === 'work') {
    if (counted) done += 1;
    phase = round >= s.settings.rounds ? 'long' : 'short';
  } else {
    phase = 'work';
    round = s.phase === 'long' ? 1 : round + 1;
  }
  const next = { ...s, phase, round, done };
  return { ...next, status: 'running', left: total(next), endsAt: now + total(next) };
}

// Lo guardado en el navegador, revisado. Si la fase termino con JONY cerrado, queda en pausa al inicio de la siguiente.
export function restore(raw, now) {
  if (!raw || typeof raw !== 'object' || !PHASES[raw.phase] || !['running', 'paused'].includes(raw.status)) return { state: idle(cleanSettings(raw && raw.settings)), missed: false };
  const settings = cleanSettings(raw.settings);
  const int = (v, min, max, d) => (Number.isInteger(v) && v >= min && v <= max ? v : d);
  const s = { status: raw.status, phase: raw.phase, round: int(raw.round, 1, settings.rounds, 1), done: int(raw.done, 0, 1000, 0), endsAt: Number(raw.endsAt) || 0, left: Number(raw.left) || 0, settings };
  if (s.status === 'paused') { s.left = Math.min(Math.max(s.left, 1000), total(s)); return { state: s, missed: false }; }
  if (s.endsAt > now) { s.endsAt = Math.min(s.endsAt, now + total(s)); return { state: s, missed: false }; }
  const next = advance(s, now);
  return { state: { ...next, status: 'paused' }, missed: true };
}
