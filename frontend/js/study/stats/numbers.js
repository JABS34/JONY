// Leer y escribir numeros en espanol. Funciones puras.

const WORDS = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50,
  sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100,
};
const TENS = 'treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa';

const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Frase hablada -> texto con numeros escritos: "cero punto cinco" -> "0.5", "treinta y dos" -> "32", "50 %" -> "0.5".
export function numbersInText(text) {
  let s = fold(text).replace(/−/g, '-');
  s = s.replace(new RegExp('\\b(' + TENS + ') y (un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\\b', 'g'), (_, a, b) => String(WORDS[a] + WORDS[b]));
  // "un" y "una" sueltos suelen ser articulos ("una media de…"): solo cuentan junto a "punto" o "coma".
  s = s.replace(/\b[a-z]+\b/g, (w) => (w in WORDS && w !== 'un' && w !== 'una' ? String(WORDS[w]) : w));
  s = s.replace(/(al |por lo )?\bmenos (?=\d)/g, (w, atLeast) => (atLeast ? w : '-')); // «al menos 3» no es un número negativo
  s = s.replace(/(\d)\s*(?:punto|coma)\s*(?=\d)/g, '$1.');
  s = s.replace(/(-?\d+(?:[.,]\d+)?)\s*(?:%|por ?ciento)/g, (_, n) => String(Number((Number(n.replace(',', '.')) / 100).toPrecision(12))));
  return s;
}

// Un solo valor: acepta "0,5", "0.5" y "50%". NaN si no es un numero.
export function parseNumber(value) {
  const s = String(value).trim().replace(/−/g, '-');
  const m = /^(-?\d+(?:[.,]\d+)?|-?[.,]\d+)\s*(%)?$/.exec(s);
  if (!m) return NaN;
  const n = Number(m[1].replace(',', '.'));
  return m[2] ? n / 100 : n;
}

// Lista de datos. "4, 8, 6", "4,8,6", "4 8 6" y "2,5; 3,5" funcionan. Devuelve { values, bad }.
export function parseList(text) {
  const s = String(text).trim().replace(/−/g, '-').replace(/\s+y\s+/g, ' ');
  const hasSeparator = /[;\s]/.test(s);
  const values = [];
  const bad = [];
  const push = (t) => { const n = parseNumber(t); if (Number.isFinite(n)) values.push(n); else bad.push(t); };
  for (const token of s.split(/[;\s]+/).map((t) => t.replace(/^,+|,+$/g, '')).filter(Boolean)) {
    // Coma pegada entre dos cifras: decimal solo si hay otro separador en la lista ("2,5 3,5").
    if (token.includes(',') && !(hasSeparator && /^-?\d+,\d+$/.test(token))) token.split(',').filter(Boolean).forEach(push);
    else push(token);
  }
  return { values, bad };
}

// Hasta 6 decimales, sin ceros de sobra y con coma decimal. Los muy pequenos van en notacion cientifica.
export function fmt(n) {
  if (typeof n === 'bigint') return groupDigits(n.toString());
  if (!Number.isFinite(n)) return '—';
  if (Object.is(n, -0)) return '0';
  if (n !== 0 && (Math.abs(n) < 1e-4 || Math.abs(n) >= 1e15)) {
    const [m, e] = n.toExponential(4).split('e');
    return String(Number(m)).replace('.', ',') + ' × 10^' + Number(e);
  }
  const [int, dec] = String(Number(n.toFixed(6))).split('.');
  return groupDigits(int) + (dec ? ',' + dec : '');
}

export function groupDigits(s) {
  const neg = s.startsWith('-');
  const d = neg ? s.slice(1) : s;
  return (neg ? '-' : '') + (d.length > 4 ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : d);
}

export const percent = (p) => fmt(Number((p * 100).toPrecision(6))) + ' %';
