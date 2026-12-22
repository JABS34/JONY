// Fechas y horas en espanol hablado ("manana a las 5 de la tarde", "en 10 minutos", "el lunes").
// Funciones puras: reciben "ahora" por parametro, asi se pueden probar. Todo en hora local del navegador.
import { alignNormalize } from '../voice/wake.js';

export const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAY_KEYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MONTH_KEYS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre|setiembre', 'octubre', 'noviembre', 'diciembre'];

const pad = (n) => String(n).padStart(2, '0');

// ---------- Claves de fecha 'YYYY-MM-DD' (aritmetica en UTC: sin problemas de cambio de hora) ----------
export function dateKey(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function parseKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return { y, m, d };
}

export function addDaysKey(key, n) {
  const { y, m, d } = parseKey(key);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
}

export function weekdayOfKey(key) {
  const { y, m, d } = parseKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12
}

export function keyToDate(key, time = '00:00') {
  const { y, m, d } = parseKey(key);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

export function formatTime(date) {
  return pad(date.getHours()) + ':' + pad(date.getMinutes());
}

// "hoy", "mañana", "ayer" o "el lunes 12 de octubre"
export function formatDayLong(key, now = new Date()) {
  const today = dateKey(now);
  if (key === today) return 'hoy';
  if (key === addDaysKey(today, 1)) return 'mañana';
  if (key === addDaysKey(today, -1)) return 'ayer';
  const { m, d } = parseKey(key);
  return 'el ' + DAY_NAMES[weekdayOfKey(key)] + ' ' + d + ' de ' + MONTH_NAMES[m - 1];
}

export function describeWhen(at, now = new Date()) {
  return formatDayLong(dateKey(at), now) + ' a las ' + formatTime(at);
}

// ---------- Interpretacion del texto ----------
const WORD_NUM = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, 'cuarenta y cinco': 45, cuarenta: 40, sesenta: 60,
};
const NUM = '(\\d{1,3}|cuarenta y cinco|cuarenta|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|sesenta)';
const toNum = (token) => (/^\d+$/.test(token) ? Number(token) : WORD_NUM[token]);

const RE_RELATIVE = new RegExp('\\b(?:en|dentro de) (?:' + NUM + ' (minutos?|horas?|dias?|semanas?)|media hora|un cuarto de hora)\\b');
const RE_NOON = /\b(?:al )?mediodia\b/;
const RE_MIDNIGHT = /\b(?:a )?medianoche\b/;
const RE_CLOCK = new RegExp(
  '\\ba (?:las|la) ' + NUM + '(?: (\\d{2}))?' +
  '(?: (y media|y cuarto|menos cuarto|y (\\d{1,2})|menos (\\d{1,2})))?' +
  '(?: ?(am|pm|a m|p m))?' +
  '(?: (?:de la|del|en la|por la) (manana|tarde|noche|madrugada|mediodia))?\\b'
);
const RE_THIS_PERIOD = /\besta (manana|tarde|noche)\b/;
const RE_AFTER_TOMORROW = /\bpasado manana\b/;
const RE_TOMORROW = /\bmanana\b/;
const RE_TODAY = /\bhoy\b/;
const RE_YESTERDAY = /\bayer\b/;
const RE_WEEKDAY = new RegExp('\\b(?:el |este |proximo |el proximo )?(' + DAY_KEYS.join('|') + ')\\b');
const RE_DAY_MONTH = new RegExp('\\b(?:el )?(?:dia )?(\\d{1,2}) de (' + MONTH_KEYS.join('|') + ')(?: de (\\d{4}))?\\b');
const RE_DAY_ONLY = /\bel (?:dia )?(\d{1,2})\b(?! de )(?! (?:minutos|horas))/;

const PERIOD_DEFAULT = { manana: '09:00', tarde: '16:00', noche: '21:00' };

function to24(hour, period, meridiem) {
  const p = meridiem ? (meridiem[0] === 'p' ? 'pm' : 'am') : period;
  if (hour >= 13) return { hour, ambiguous: false };
  if (p === 'pm' || p === 'tarde') return { hour: hour < 12 ? hour + 12 : hour, ambiguous: false };
  if (p === 'noche') return { hour: hour === 12 ? 0 : hour <= 5 ? hour : hour + 12, ambiguous: false };
  if (p === 'am' || p === 'manana' || p === 'madrugada') return { hour: hour === 12 ? 0 : hour, ambiguous: false };
  if (p === 'mediodia') return { hour: 12, ambiguous: false };
  if (hour === 0 || hour === 12) return { hour, ambiguous: false };
  if (hour <= 6) return { hour: hour + 12, ambiguous: false }; // "a las 5" casi siempre es la tarde
  return { hour, ambiguous: true };                            // 7 a 11 sin aclarar: manana, salvo que ya paso
}

// -> { date, time, inMinutes, ambiguousHour, periodDefault, spans, hasWhen }
export function parseWhen(text, now = new Date()) {
  const a = alignNormalize(text);
  const today = dateKey(now);
  const out = { date: null, time: null, inMinutes: null, ambiguousHour: null, periodDefault: null, spans: [], hasWhen: false };
  const overlaps = (s, e) => out.spans.some(([x, y]) => s < y && e > x);
  const take = (m) => out.spans.push([m.index, m.index + m[0].length]);

  // 1) "en 10 minutos", "dentro de 2 horas", "en 3 dias", "en media hora"
  let m = RE_RELATIVE.exec(a);
  if (m) {
    take(m);
    if (m[1]) {
      const n = toNum(m[1]);
      const unit = m[2];
      if (unit.startsWith('minuto')) out.inMinutes = n;
      else if (unit.startsWith('hora')) out.inMinutes = n * 60;
      else out.date = addDaysKey(today, unit.startsWith('dia') ? n : n * 7);
    } else {
      out.inMinutes = m[0].includes('media') ? 30 : 15;
    }
  }

  // 2) hora del dia
  if (out.inMinutes === null) {
    m = RE_CLOCK.exec(a);
    if (m && !overlaps(m.index, m.index + m[0].length)) {
      take(m);
      let hour = toNum(m[1]);
      let minute = m[2] ? Number(m[2]) : 0;
      const mod = m[3];
      if (mod) {
        if (mod === 'y media') minute = 30;
        else if (mod === 'y cuarto') minute = 15;
        else if (mod === 'menos cuarto') { hour -= 1; minute = 45; }
        else if (m[4]) minute = Number(m[4]);
        else if (m[5]) { hour -= 1; minute = 60 - Number(m[5]); }
      }
      if (hour < 0) hour = 23;
      if (hour <= 24 && minute <= 59) {
        const r = to24(hour % 24, m[7], m[6] ? m[6].replace(' ', '') : null);
        out.time = pad(r.hour) + ':' + pad(minute);
        if (r.ambiguous) out.ambiguousHour = { hour: r.hour, minute };
      }
    } else if ((m = RE_NOON.exec(a)) && !overlaps(m.index, m.index + m[0].length)) {
      take(m); out.time = '12:00';
    } else if ((m = RE_MIDNIGHT.exec(a)) && !overlaps(m.index, m.index + m[0].length)) {
      take(m); out.time = '00:00';
    }
  }

  // "esta noche / esta tarde / esta manana": hoy, con una hora por defecto si no dijiste otra
  m = RE_THIS_PERIOD.exec(a);
  if (m && !overlaps(m.index, m.index + m[0].length)) {
    take(m);
    if (!out.date) out.date = today;
    out.periodDefault = PERIOD_DEFAULT[m[1]];
  }

  // 3) fecha (gana la primera que encaje, de la mas especifica a la mas general)
  const free = (re) => { const x = re.exec(a); return x && !overlaps(x.index, x.index + x[0].length) ? x : null; };
  if (!out.date) {
    if ((m = free(RE_AFTER_TOMORROW))) { take(m); out.date = addDaysKey(today, 2); }
    else if ((m = free(RE_TOMORROW))) { take(m); out.date = addDaysKey(today, 1); }
    else if ((m = free(RE_TODAY))) { take(m); out.date = today; }
    else if ((m = free(RE_YESTERDAY))) { take(m); out.date = addDaysKey(today, -1); }
    else if ((m = free(RE_DAY_MONTH))) {
      const day = Number(m[1]);
      const month = MONTH_KEYS.findIndex((k) => new RegExp('^(?:' + k + ')$').test(m[2])) + 1;
      let year = m[3] ? Number(m[3]) : now.getFullYear();
      if (day >= 1 && day <= daysInMonth(year, month)) {
        let key = year + '-' + pad(month) + '-' + pad(day);
        if (!m[3] && key < today) { year += 1; if (day <= daysInMonth(year, month)) key = year + '-' + pad(month) + '-' + pad(day); }
        take(m); out.date = key;
      }
    } else if ((m = free(RE_WEEKDAY))) {
      take(m);
      const target = DAY_KEYS.indexOf(m[1]);
      let diff = (target - weekdayOfKey(today) + 7) % 7;
      if (diff === 0) diff = 7;
      out.date = addDaysKey(today, diff);
    } else if ((m = free(RE_DAY_ONLY))) {
      const day = Number(m[1]);
      let y = now.getFullYear(); let mo = now.getMonth() + 1;
      let key = null;
      for (let i = 0; i < 2 && !key; i++) {
        if (day >= 1 && day <= daysInMonth(y, mo)) {
          const k = y + '-' + pad(mo) + '-' + pad(day);
          if (k >= today) key = k;
        }
        mo += 1; if (mo > 12) { mo = 1; y += 1; }
      }
      if (key) { take(m); out.date = key; }
    }
  }

  out.hasWhen = Boolean(out.date || out.time || out.inMinutes !== null || out.periodDefault);
  return out;
}

// Convierte lo interpretado en un momento concreto. -> { at: Date|null, past: boolean }
export function resolveInstant(parsed, now = new Date(), { defaultTime = '09:00' } = {}) {
  if (parsed.inMinutes !== null) return { at: new Date(now.getTime() + parsed.inMinutes * 60000), past: false };
  const time = parsed.time || (parsed.periodDefault && !parsed.ambiguousHour ? parsed.periodDefault : null);
  if (!parsed.date && !time) return { at: null, past: false };

  if (!parsed.date) {
    const today = dateKey(now);
    let at = keyToDate(today, time);
    if (at <= now) {
      const alt = parsed.ambiguousHour ? keyToDate(today, pad((parsed.ambiguousHour.hour + 12) % 24) + ':' + pad(parsed.ambiguousHour.minute)) : null;
      at = alt && alt > now ? alt : keyToDate(addDaysKey(today, 1), time);
    }
    return { at, past: false };
  }
  const at = keyToDate(parsed.date, time || defaultTime);
  return { at, past: at <= now };
}
