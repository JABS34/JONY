// Factorial, permutaciones y combinaciones exactas (BigInt), mas la probabilidad simple. Funciones puras.
import { fmt, percent } from './numbers.js';
import { StatsError } from './errors.js';

const MAX_N = 500;

function needInt(n, name, max = MAX_N) {
  if (!Number.isInteger(n) || n < 0) throw new StatsError(name + ' debe ser un número entero, de 0 en adelante.');
  if (n > max) throw new StatsError(name + ' es demasiado grande: el máximo es ' + max + '.');
}

// producto from·(from-1)·…·to
function product(from, to) {
  let out = 1n;
  for (let i = BigInt(from); i >= BigInt(to); i--) out *= i;
  return out;
}

export const factorialValue = (n) => product(n, 1);
export const combinationsValue = (n, r) => { const k = Math.min(r, n - r); return product(n, n - k + 1) / product(k, 1); };

const chain = (from, to) => {
  if (from < to) return '1';
  const all = [];
  for (let i = from; i >= to; i--) all.push(i);
  return all.length > 8 ? all.slice(0, 4).join(' × ') + ' × … × ' + all.slice(-2).join(' × ') : all.join(' × ');
};

// Numeros enormes: en pantalla se muestran completos hasta 60 cifras; en voz, aproximados.
function big(value) {
  const s = value.toString();
  return s.length <= 60 ? fmt(value) : s[0] + ',' + s.slice(1, 7) + ' × 10^' + (s.length - 1);
}
function spokenBig(value) {
  const s = value.toString();
  return s.length <= 15 ? fmt(value) : 'aproximadamente ' + s[0] + ',' + s.slice(1, 3) + ' por diez a la ' + (s.length - 1);
}

export function factorial(n) {
  needInt(n, 'El número');
  const value = factorialValue(n);
  return {
    title: 'Factorial de ' + n, value,
    steps: [
      { label: 'Fórmula', text: 'n! es el producto de todos los enteros desde n hasta 1. Por definición, 0! = 1.' },
      { label: 'Sustituir', text: n < 2 ? n + '! = 1' : n + '! = ' + chain(n, 1) },
      { label: 'Resultado', text: n + '! = ' + big(value) },
    ],
    result: [[n + '!', big(value)]],
    spoken: 'El factorial de ' + n + ' es ' + spokenBig(value) + '.',
  };
}

function needPair(n, r) {
  needInt(n, 'El total n');
  needInt(r, 'La cantidad elegida r');
  if (r > n) throw new StatsError('No puedes elegir ' + r + ' elementos de un total de ' + n + ': r no puede ser mayor que n.');
}

export function permutations(n, r) {
  needPair(n, r);
  const value = product(n, n - r + 1);
  return {
    title: 'Permutaciones de ' + n + ' en ' + r, value,
    steps: [
      { label: '¿Importa el orden?', text: 'Sí. Por eso son permutaciones, sin repetir elementos.' },
      { label: 'Fórmula', text: 'P(n, r) = n! / (n − r)!' },
      { label: 'Sustituir', text: 'P(' + n + ', ' + r + ') = ' + n + '! / (' + n + ' − ' + r + ')! = ' + n + '! / ' + (n - r) + '!' },
      { label: 'Simplificar', text: 'Se cancela ' + (n - r) + '! y queda: ' + chain(n, n - r + 1) },
      { label: 'Resultado', text: 'P(' + n + ', ' + r + ') = ' + big(value) },
    ],
    result: [['P(' + n + ', ' + r + ')', big(value)]],
    spoken: 'Hay ' + spokenBig(value) + ' permutaciones de ' + n + ' elementos tomados de ' + r + ' en ' + r + '. El orden sí importa.',
  };
}

export function combinations(n, r) {
  needPair(n, r);
  const value = combinationsValue(n, r);
  const k = Math.min(r, n - r);
  return {
    title: 'Combinaciones de ' + n + ' en ' + r, value,
    steps: [
      { label: '¿Importa el orden?', text: 'No. Por eso son combinaciones.' },
      { label: 'Fórmula', text: 'C(n, r) = n! / (r! · (n − r)!)' },
      { label: 'Sustituir', text: 'C(' + n + ', ' + r + ') = ' + n + '! / (' + r + '! · ' + (n - r) + '!)' },
      { label: 'Simplificar', text: 'Se cancela ' + (n - k) + '! y queda: (' + chain(n, n - k + 1) + ') / (' + chain(k, 1) + ')' },
      { label: 'Resultado', text: 'C(' + n + ', ' + r + ') = ' + big(value) },
    ],
    result: [['C(' + n + ', ' + r + ')', big(value)]],
    spoken: 'Hay ' + spokenBig(value) + ' combinaciones de ' + n + ' elementos tomados de ' + r + ' en ' + r + '. El orden no importa.',
  };
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export function simpleProbability(favorable, total) {
  needInt(favorable, 'Los casos favorables', 1e9);
  needInt(total, 'Los casos posibles', 1e9);
  if (!total) throw new StatsError('Los casos posibles no pueden ser cero.');
  if (favorable > total) throw new StatsError('Los casos favorables no pueden ser más que los posibles.');
  const p = favorable / total;
  const g = gcd(favorable, total);
  return {
    title: 'Probabilidad de ' + favorable + ' entre ' + total, value: p,
    steps: [
      { label: 'Fórmula', text: 'P(A) = casos favorables / casos posibles (si todos son igual de probables)' },
      { label: 'Sustituir', text: 'P(A) = ' + favorable + ' / ' + total + (g > 1 ? ' = ' + favorable / g + ' / ' + total / g : '') },
      { label: 'Resultado', text: 'P(A) = ' + fmt(p) + ' = ' + percent(p) },
      { label: 'Complemento', text: 'Que no ocurra: 1 − ' + fmt(p) + ' = ' + fmt(1 - p) },
    ],
    result: [['P(A)', fmt(p)], ['En porcentaje', percent(p)]],
    spoken: 'La probabilidad es ' + fmt(Number(p.toFixed(4))) + ', es decir, ' + percent(Number(p.toFixed(4))) + '.',
  };
}
