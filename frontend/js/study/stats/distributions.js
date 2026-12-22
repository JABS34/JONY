// Binomial, normal y teorema de Bayes paso a paso. Funciones puras.
import { fmt, percent } from './numbers.js';
import { combinationsValue } from './counting.js';
import { StatsError } from './errors.js';

function needProb(p, name) {
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new StatsError(name + ' debe estar entre 0 y 1 (o entre 0 % y 100 %).');
}
const spokenP = (p) => fmt(Number(p.toFixed(4))) + ', es decir, ' + percent(Number(p.toFixed(4)));

// logaritmo de un BigInt positivo sin desbordar
function logBig(v) {
  const s = v.toString();
  return Math.log(Number('0.' + s.slice(0, 17))) + s.length * Math.LN10;
}

export function binomialPmf(n, k, p) {
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  const c = combinationsValue(n, k);
  if (n <= 50) return Number(c) * p ** k * (1 - p) ** (n - k);
  return Math.exp(logBig(c) + k * Math.log(p) + (n - k) * Math.log1p(-p));
}

const MODES = {
  exact: { sign: '=', words: 'exactamente ' },
  atMost: { sign: '≤', words: 'como máximo ' },
  atLeast: { sign: '≥', words: 'al menos ' },
};

export function binomial(n, p, k, mode = 'exact') {
  if (!Number.isInteger(n) || n < 1 || n > 500) throw new StatsError('Los ensayos n deben ser un entero entre 1 y 500.');
  if (!Number.isInteger(k) || k < 0 || k > n) throw new StatsError('Los éxitos k deben ser un entero entre 0 y ' + n + '.');
  needProb(p, 'La probabilidad p');
  const q = 1 - p;
  const pk = binomialPmf(n, k, p);
  const range = (a, b) => { let t = 0; for (let i = a; i <= b; i++) t += binomialPmf(n, i, p); return Math.min(1, t); };
  const value = mode === 'atMost' ? range(0, k) : mode === 'atLeast' ? range(k, n) : pk;
  const { sign, words } = MODES[mode];
  const steps = [
    { label: 'Datos', text: 'n = ' + n + ' ensayos, p = ' + fmt(p) + ', q = 1 − p = ' + fmt(q) + ', k = ' + k },
    { label: 'Fórmula', text: 'P(X = k) = C(n, k) · p^k · q^(n − k)' },
    { label: 'Combinaciones', text: 'C(' + n + ', ' + k + ') = ' + fmt(n <= 50 ? combinationsValue(n, k) : Number(combinationsValue(n, k))) },
    { label: 'Sustituir', text: 'P(X = ' + k + ') = C(' + n + ', ' + k + ') · ' + fmt(p) + '^' + k + ' · ' + fmt(q) + '^' + (n - k) + ' = ' + fmt(pk) },
  ];
  if (mode === 'atMost') steps.push({ label: 'Acumular', text: 'Se suman P(X = 0) hasta P(X = ' + k + ') = ' + fmt(value) });
  if (mode === 'atLeast') steps.push({ label: 'Acumular', text: 'Se suman P(X = ' + k + ') hasta P(X = ' + n + ') = ' + fmt(value) });
  steps.push({ label: 'Media y desviación', text: 'μ = n·p = ' + fmt(n * p) + '; σ = √(n·p·q) = ' + fmt(Math.sqrt(n * p * q)) });
  return {
    title: 'Distribución binomial', value, steps,
    result: [['P(X ' + sign + ' ' + k + ')', fmt(value)], ['En porcentaje', percent(value)]],
    spoken: 'La probabilidad de obtener ' + words + k + (k === 1 ? ' éxito' : ' éxitos') + ' en ' + n + ' ensayos es ' + spokenP(value) + '.',
  };
}

// Funcion de distribucion normal estandar: serie cerca de 0 y fraccion continua en las colas (error < 1e-13).
export function phi(z) {
  if (z < 0) return upper(-z);
  return 1 - upper(z);
}
function upper(z) { // P(Z > z), z >= 0
  if (z > 38) return 0;
  const density = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  if (z < 3) {
    let term = z; let s = z;
    for (let i = 1; Math.abs(term) > 1e-17 && i < 200; i++) { term *= (z * z) / (2 * i + 1); s += term; }
    return 0.5 - density * s;
  }
  let f = 0;
  for (let i = 60; i >= 1; i--) f = i / (z + f);
  return density / (z + f);
}

// kind: 'less' P(X<a), 'greater' P(X>a), 'between' P(a<X<b)
export function normal(mean, sd, kind, a, b) {
  if (![mean, sd, a].every(Number.isFinite) || (kind === 'between' && !Number.isFinite(b))) throw new StatsError('Faltan números: necesito la media, la desviación y el valor de X.');
  if (sd <= 0) throw new StatsError('La desviación estándar debe ser mayor que cero.');
  const [lo, hi] = kind === 'between' && a > b ? [b, a] : [a, b];
  const z1 = (lo - mean) / sd;
  const shown1 = fmt(Number(z1.toFixed(4)));
  const steps = [
    { label: 'Datos', text: 'μ = ' + fmt(mean) + ', σ = ' + fmt(sd) },
    { label: 'Estandarizar', text: 'z = (x − μ) / σ = (' + fmt(lo) + ' − ' + fmt(mean) + ') / ' + fmt(sd) + ' = ' + shown1 },
  ];
  let value; let name; let words;
  if (kind === 'between') {
    const z2 = (hi - mean) / sd;
    const shown2 = fmt(Number(z2.toFixed(4)));
    value = z1 > 0 ? phi(-z1) - phi(-z2) : phi(z2) - phi(z1); // en la cola derecha se resta por el lado preciso
    steps.push({ label: 'Segundo valor', text: 'z = (' + fmt(hi) + ' − ' + fmt(mean) + ') / ' + fmt(sd) + ' = ' + shown2 });
    steps.push({ label: 'Tabla normal', text: 'Φ(' + shown2 + ') = ' + fmt(phi(z2)) + ' y Φ(' + shown1 + ') = ' + fmt(phi(z1)) });
    steps.push({ label: 'Restar', text: fmt(phi(z2)) + ' − ' + fmt(phi(z1)) + ' = ' + fmt(value) });
    name = 'P(' + fmt(lo) + ' < X < ' + fmt(hi) + ')'; words = 'esté entre ' + fmt(lo) + ' y ' + fmt(hi);
  } else {
    steps.push({ label: 'Tabla normal', text: 'Φ(' + shown1 + ') = P(Z < ' + shown1 + ') = ' + fmt(phi(z1)) });
    if (kind === 'greater') {
      value = phi(-z1);
      steps.push({ label: 'Complemento', text: 'P(X > ' + fmt(lo) + ') = 1 − ' + fmt(phi(z1)) + ' = ' + fmt(value) });
      name = 'P(X > ' + fmt(lo) + ')'; words = 'sea mayor que ' + fmt(lo);
    } else {
      value = phi(z1);
      name = 'P(X < ' + fmt(lo) + ')'; words = 'sea menor que ' + fmt(lo);
    }
  }
  return {
    title: 'Distribución normal', value, steps,
    result: [[name, fmt(value)], ['En porcentaje', percent(value)]],
    spoken: 'La probabilidad de que el valor ' + words + ' es ' + spokenP(value) + '.',
  };
}

// prior = P(A), sens = P(B|A), falsePos = P(B|no A)
export function bayes(prior, sens, falsePos) {
  needProb(prior, 'P(A)'); needProb(sens, 'P(B|A)'); needProb(falsePos, 'P(B|no A)');
  const a = prior * sens;
  const b = (1 - prior) * falsePos;
  if (a + b === 0) throw new StatsError('Con esos números B nunca ocurre, así que no se puede calcular P(A|B).');
  const value = a / (a + b);
  return {
    title: 'Teorema de Bayes', value,
    steps: [
      { label: 'Datos', text: 'P(A) = ' + fmt(prior) + ', P(B|A) = ' + fmt(sens) + ', P(B|no A) = ' + fmt(falsePos) },
      { label: 'Complemento', text: 'P(no A) = 1 − ' + fmt(prior) + ' = ' + fmt(1 - prior) },
      { label: 'Probabilidad total', text: 'P(B) = ' + fmt(sens) + ' · ' + fmt(prior) + ' + ' + fmt(falsePos) + ' · ' + fmt(1 - prior) + ' = ' + fmt(a) + ' + ' + fmt(b) + ' = ' + fmt(a + b) },
      { label: 'Fórmula', text: 'P(A|B) = P(B|A) · P(A) / P(B)' },
      { label: 'Resultado', text: 'P(A|B) = ' + fmt(a) + ' / ' + fmt(a + b) + ' = ' + fmt(value) },
    ],
    result: [['P(A|B)', fmt(value)], ['En porcentaje', percent(value)]],
    spoken: 'Sabiendo que ocurrió B, la probabilidad de A es ' + spokenP(value) + '. Antes era ' + percent(prior) + '.',
  };
}
