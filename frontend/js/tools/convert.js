// Conversor de unidades y de bases numericas. Funciones puras.
import { wordsToNumbers } from './calc/words.js';

// factor: cuanto vale 1 unidad en la unidad base de su grupo.
export const GROUPS = {
  longitud: { label: 'Longitud', units: { mm: ['milímetros', 0.001], cm: ['centímetros', 0.01], m: ['metros', 1], km: ['kilómetros', 1000], in: ['pulgadas', 0.0254], ft: ['pies', 0.3048], yd: ['yardas', 0.9144], mi: ['millas', 1609.344] } },
  peso: { label: 'Peso', units: { mg: ['miligramos', 1e-6], g: ['gramos', 0.001], kg: ['kilogramos', 1], t: ['toneladas', 1000], oz: ['onzas', 0.028349523125], lb: ['libras', 0.45359237], qq: ['quintales', 45.359237] } },
  temperatura: { label: 'Temperatura', units: { c: ['grados Celsius'], f: ['grados Fahrenheit'], k: ['kelvin'] } },
  datos: { label: 'Datos', units: { bit: ['bits', 0.125], b: ['bytes', 1], kb: ['kilobytes', 1e3], mb: ['megabytes', 1e6], gb: ['gigabytes', 1e9], tb: ['terabytes', 1e12], kib: ['kibibytes', 1024], mib: ['mebibytes', 1024 ** 2], gib: ['gibibytes', 1024 ** 3], tib: ['tebibytes', 1024 ** 4], mbit: ['megabits', 125000], gbit: ['gigabits', 1.25e8] } },
  tiempo: { label: 'Tiempo', units: { ms: ['milisegundos', 0.001], s: ['segundos', 1], min: ['minutos', 60], h: ['horas', 3600], d: ['días', 86400], sem: ['semanas', 604800] } },
  volumen: { label: 'Volumen', units: { ml: ['mililitros', 0.001], l: ['litros', 1], m3: ['metros cúbicos', 1000], gal: ['galones', 3.785411784], floz: ['onzas líquidas', 0.0295735295625] } },
  area: { label: 'Área', units: { cm2: ['centímetros cuadrados', 1e-4], m2: ['metros cuadrados', 1], km2: ['kilómetros cuadrados', 1e6], ha: ['hectáreas', 1e4], ft2: ['pies cuadrados', 0.09290304], ac: ['acres', 4046.8564224] } },
  velocidad: { label: 'Velocidad', units: { kmh: ['kilómetros por hora', 1 / 3.6], ms1: ['metros por segundo', 1], mph: ['millas por hora', 0.44704], kn: ['nudos', 1852 / 3600] } },
};
export const BASES = { 2: 'binario', 8: 'octal', 10: 'decimal', 16: 'hexadecimal' };

const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const EXTRA = { kilos: 'kg', kilo: 'kg', centigrados: 'c', celsius: 'c', 'grados centigrados': 'c', 'grados c': 'c', fahrenheit: 'f', 'grados f': 'f', kelvins: 'k', 'km/h': 'kmh', 'm/s': 'ms1', 'kilometro por hora': 'kmh', 'metro por segundo': 'ms1', gigas: 'gb', giga: 'gb', megas: 'mb', mega: 'mb', teras: 'tb', tera: 'tb', kilometro: 'km', dia: 'd', metro: 'm', litro: 'l', byte: 'b', mebibyte: 'mib', "'": 'ft', '"': 'in' };

const ALIASES = (() => {
  const map = new Map();
  for (const [group, { units }] of Object.entries(GROUPS)) for (const [id, [name]] of Object.entries(units)) {
    const plain = fold(name);
    const single = plain.split(' ').map((w) => (/ones$/.test(w) ? w.slice(0, -2) : /(?:[rntl])es$/.test(w) && !/(?:metros|bytes)$/.test(w) && w !== 'pies' ? w.slice(0, -2) : w === 'por' ? w : w.replace(/s$/, ''))).join(' ');
    for (const a of [plain, single, id === 'ms1' ? 'm/s' : id]) if (!map.has(a)) map.set(a, { group, id });
  }
  for (const [a, id] of Object.entries(EXTRA)) for (const [group, { units }] of Object.entries(GROUPS)) if (units[id]) map.set(a, { group, id });
  return map;
})();
export const findUnit = (text) => ALIASES.get(fold(text).replace(/\s+/g, ' ').trim()) || null;

export function convert(value, group, from, to) {
  if (!Number.isFinite(value)) return NaN;
  let r;
  if (group === 'temperatura') {
    const c = from === 'c' ? value : from === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    if (c < -273.15 - 1e-9) return NaN; // por debajo del cero absoluto
    r = to === 'c' ? c : to === 'f' ? (c * 9) / 5 + 32 : c + 273.15;
  } else {
    const { units } = GROUPS[group];
    r = (value * units[from][1]) / units[to][1];
  }
  return Number(r.toPrecision(12));
}

const DIGITS = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[\da-f]+$/i };
// Enteros sin signo de cualquier tamano razonable. null si el texto no pertenece a esa base.
export function convertBase(text, from, to) {
  const s = String(text).replace(/[\s_]/g, '').replace(from === 16 ? /^(?:0x|#)/i : from === 2 ? /^0b/i : /^$/, '');
  if (!s || s.length > 256 || !DIGITS[from].test(s)) return null;
  const n = BigInt((from === 16 ? '0x' : from === 8 ? '0o' : from === 2 ? '0b' : '') + s);
  return n.toString(to).toUpperCase();
}

const baseOf = (w) => ({ binario: 2, octal: 8, decimal: 10, hexadecimal: 16, hexa: 16, hex: 16 })[w];
const number = (s) => { const t = s.replace(/\s/g, ''); return /^-?\d+(?:[.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN; };

// "convierte 5 millas a kilometros", "cuantos metros son 3 pies", "255 a binario", "FF de hexadecimal a decimal"
export function parseConversion(text) {
  let s = fold(text).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  s = s.replace(/^(?:cuanto (?:es|son|equivale|equivalen)|convierte|convierteme|convertir|pasa|pasame|pasar|transforma)\s+/, '');
  const base = /^(?:el (?:numero )?)?([\da-f]+)\s*(?:(?:de|en|desde)?\s*(binario|octal|decimal|hexadecimal|hexa|hex)\s+)?(?:a|en|es)\s+(binario|octal|decimal|hexadecimal|hexa|hex)$/.exec(s);
  if (base) {
    const from = base[2] ? baseOf(base[2]) : 10;
    if (base[2] || /^\d+$/.test(base[1])) return { kind: 'base', value: base[1].toUpperCase(), from, to: baseOf(base[3]) };
  }
  s = wordsToNumbers(s).replace(/\bmenos (?=\d)/, '-').replace(/(\d) (?:coma|punto) (?=\d)/, '$1.');
  let m = /^cuant[oa]s? (.+?) (?:son|hay en|tiene|tienen|equivalen a|es|equivale a) (-?\d+(?:[.,]\d+)?) ?(.+)$/.exec(s);
  let parts = m && [m[2], m[3], m[1]];
  if (!parts) { m = /^(-?\d+(?:[.,]\d+)?) ?(.+?) (?:a|en) (.+)$/.exec(s); parts = m && [m[1], m[2], m[3]]; }
  if (!parts) return null;
  let from = findUnit(parts[1]);
  let to = findUnit(parts[2]);
  // "onzas" sirve para peso y para liquidos: manda la otra unidad.
  if (from && to && from.group !== to.group) {
    if (from.id === 'oz' && to.group === 'volumen') from = { group: 'volumen', id: 'floz' };
    if (to.id === 'oz' && from.group === 'volumen') to = { group: 'volumen', id: 'floz' };
  }
  const value = number(parts[0]);
  if (!from || !to || !Number.isFinite(value)) return null;
  return from.group === to.group ? { kind: 'unit', value, group: from.group, from: from.id, to: to.id } : { kind: 'mismatch', from, to };
}
export const unitName = (group, id) => GROUPS[group].units[id][0];
