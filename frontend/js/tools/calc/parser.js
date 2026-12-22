// Calculadora: analiza y resuelve expresiones sin eval. Funcion pura.
//   + - * / ^ ( ) % ! , coma o punto decimal, sqrt cbrt sin cos tan log ln abs, pi, e, ans, y ° para grados.
export class CalcError extends Error { constructor(m) { super(m); this.name = 'CalcError'; } }

const MAX_LENGTH = 300;
const MAX_DEPTH = 60;
const FUNCTIONS = {
  sqrt: (x) => { if (x < 0) throw new CalcError('La raíz cuadrada de un número negativo no es un número real.'); return Math.sqrt(x); },
  cbrt: Math.cbrt, sin: Math.sin, cos: Math.cos,
  tan: (x) => { if (Math.abs(Math.cos(x)) < 1e-12) throw new CalcError('La tangente no existe en ese ángulo.'); return Math.tan(x); },
  log: (x) => { if (x <= 0) throw new CalcError('El logaritmo necesita un número mayor que cero.'); return Math.log10(x); },
  ln: (x) => { if (x <= 0) throw new CalcError('El logaritmo necesita un número mayor que cero.'); return Math.log(x); },
  abs: Math.abs,
};
const CONSTANTS = { pi: Math.PI, e: Math.E };

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new CalcError('El factorial solo existe para enteros desde 0.');
  if (n > 170) throw new CalcError('Ese factorial es demasiado grande (máximo 170).');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// 1.234,56 -> 1234.56 · 3,5 -> 3.5 · 1.234.567 -> 1234567 · 3.5 -> 3.5
function toNumber(raw) {
  const commas = raw.split(',').length - 1;
  const dots = raw.split('.').length - 1;
  let s = raw;
  if (commas && dots) s = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
  else if (dots > 1) s = raw.replace(/\./g, '');
  else if (commas > 1) s = raw.replace(/,/g, '');
  else s = raw.replace(',', '.');
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s)) throw new CalcError('No entiendo el número «' + raw + '».');
  return Number(s);
}

function tokenize(text) {
  const s = String(text).toLowerCase().replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^').replace(/√/g, ' sqrt ').replace(/π/g, ' pi ').replace(/²/g, '^2').replace(/³/g, '^3');
  if (s.length > MAX_LENGTH) throw new CalcError('La operación es demasiado larga.');
  const tokens = [];
  const re = /\s*(?:([\d.,]*\d[\d.,]*|\.\d+)|([a-z]+)|([-+*/^()%!°]))/y;
  let at = 0;
  while (at < s.length) {
    if (!s.slice(at).trim()) break;
    re.lastIndex = at;
    const m = re.exec(s);
    if (!m) throw new CalcError('No entiendo «' + s.slice(at).trim().slice(0, 12) + '».');
    if (m[1] !== undefined) tokens.push({ t: 'num', v: toNumber(m[1]) });
    else if (m[2] !== undefined) {
      const known = Object.prototype.hasOwnProperty.call(FUNCTIONS, m[2]) ? 'fn' : Object.prototype.hasOwnProperty.call(CONSTANTS, m[2]) || m[2] === 'ans' ? 'const' : null;
      if (!known) throw new CalcError('No conozco «' + m[2] + '».');
      tokens.push({ t: known, v: m[2] });
    } else tokens.push({ t: m[3] });
    at = re.lastIndex;
  }
  return tokens;
}

// -> { value, operations }: operations = 0 si solo habia un numero suelto
export function calculate(text, { ans = 0 } = {}) {
  const tokens = tokenize(text);
  if (!tokens.length) throw new CalcError('Escribe una operación.');
  let i = 0;
  let depth = 0;
  let operations = 0;
  const peek = () => (tokens[i] ? tokens[i].t : null);
  const starts = (t) => t === 'num' || t === 'fn' || t === 'const' || t === '(';

  // Devuelve { v, pct }: pct marca "10%" para que 200 + 10% sea 220.
  function sum() {
    if (++depth > MAX_DEPTH) throw new CalcError('Hay demasiados paréntesis.');
    let left = product();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[i++].t;
      const right = product();
      const r = right.pct ? left.v * right.v : right.v;
      left = { v: op === '+' ? left.v + r : left.v - r };
      operations++;
    }
    depth--;
    return left;
  }
  function product() {
    let left = unary();
    for (;;) {
      const op = peek();
      if (op === '*' || op === '/') {
        i++;
        const right = unary();
        if (op === '/' && right.v === 0) throw new CalcError('No se puede dividir entre cero.');
        left = { v: op === '*' ? left.v * right.v : left.v / right.v };
      } else if (starts(op) && tokens[i - 1].t !== 'num' ? true : op === '(' || op === 'fn' || op === 'const') left = { v: left.v * unary().v }; // 2(3+4), 2pi
      else return left;
      operations++;
    }
  }
  function unary() {
    let sign = 1;
    while (peek() === '-' || peek() === '+') if (tokens[i++].t === '-') sign = -sign;
    const p = power();
    return sign === 1 ? p : { v: -p.v, pct: p.pct };
  }
  function power() {
    const base = postfix();
    if (peek() !== '^') return base;
    i++;
    operations++;
    const v = base.v ** unary().v; // la potencia agrupa por la derecha
    if (Number.isNaN(v)) throw new CalcError('Esa potencia no es un número real.');
    return { v };
  }
  function postfix() {
    let out = atom();
    for (;;) {
      if (peek() === '!') { out = { v: factorial(out.v) }; operations++; } else if (peek() === '%') { out = { v: out.v / 100, pct: true }; operations++; } else if (peek() === '°') out = { v: (out.v * Math.PI) / 180 };
      else return out;
      i++;
    }
  }
  function atom() {
    const tok = tokens[i++];
    if (!tok) throw new CalcError('La operación está incompleta.');
    if (tok.t === 'num') return { v: tok.v };
    if (tok.t === 'const') return { v: tok.v === 'ans' ? ans : CONSTANTS[tok.v] };
    if (tok.t === 'fn') { operations++; return { v: FUNCTIONS[tok.v](peek() === '(' ? postfix().v : unary().v) }; }
    if (tok.t === '(') {
      const inside = sum();
      if (peek() !== ')') throw new CalcError('Falta cerrar un paréntesis.');
      i++;
      return { v: inside.v };
    }
    throw new CalcError(tok.t === ')' ? 'Sobra un paréntesis.' : 'La operación está incompleta.');
  }

  const { v } = sum();
  if (i < tokens.length) throw new CalcError(tokens[i].t === ')' ? 'Sobra un paréntesis.' : 'Falta un signo entre dos números.');
  if (!Number.isFinite(v)) throw new CalcError('El resultado es demasiado grande.');
  return { value: Number(v.toPrecision(12)), operations };
}
