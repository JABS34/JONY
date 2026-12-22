// Estadistica descriptiva paso a paso. Funciones puras: { title, steps: [{ label, text }], result: [[nombre, valor]], spoken }.
import { fmt } from './numbers.js';
import { StatsError } from './errors.js';

const MAX_DATA = 500;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const clean = (n) => Number(n.toPrecision(12)); // quita el ruido de coma flotante (0.1 + 0.2)

// Cuartil por el metodo de las mitades (el de los libros de texto): la mediana no entra en las mitades si n es impar.
function median(sorted) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : clean((sorted[mid - 1] + sorted[mid]) / 2);
}

const preview = (xs, sep) => (xs.length > 12 ? xs.slice(0, 10).map(fmt).join(sep) + sep + '…' + sep + fmt(xs[xs.length - 1]) : xs.map(fmt).join(sep));

export function describe(values) {
  if (!Array.isArray(values) || values.length < 2) throw new StatsError('Necesito al menos dos datos.');
  if (values.length > MAX_DATA) throw new StatsError('Son demasiados datos: el máximo es ' + MAX_DATA + '.');
  if (values.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e12)) throw new StatsError('Hay un dato que no es un número válido.');

  const n = values.length;
  const sorted = values.slice().sort((a, b) => a - b);
  const total = clean(sum(values));
  const mean = clean(total / n);
  const med = median(sorted);

  const counts = new Map();
  for (const v of sorted) counts.set(v, (counts.get(v) || 0) + 1);
  const top = Math.max(...counts.values());
  const modes = top > 1 && [...counts.values()].some((c) => c < top) || (top > 1 && counts.size === 1) ? [...counts].filter(([, c]) => c === top).map(([v]) => v) : [];

  const ss = clean(sum(values.map((v) => (v - mean) ** 2)));
  const varS = clean(ss / (n - 1));
  const varP = clean(ss / n);
  const sdS = Math.sqrt(varS);
  const range = clean(sorted[n - 1] - sorted[0]);
  const half = Math.floor(n / 2);
  const q1 = median(sorted.slice(0, half));
  const q3 = median(sorted.slice(n - half));
  const modeText = modes.length ? modes.slice(0, 6).map(fmt).join(' y ') : 'no hay';

  return {
    title: 'Estadística descriptiva',
    values: { n, mean, median: med, modes, range, varS, varP, sdS, sdP: Math.sqrt(varP), q1, q3 },
    steps: [
      { label: 'Datos', text: 'n = ' + n + '. Ordenados: ' + preview(sorted, ' · ') },
      { label: 'Media', text: 'Suma entre cantidad: (' + preview(values, ' + ') + ') / ' + n + ' = ' + fmt(total) + ' / ' + n + ' = ' + fmt(mean) },
      { label: 'Mediana', text: n % 2 ? 'Cantidad impar: el dato central es el número ' + (half + 1) + ', o sea ' + fmt(med) : 'Cantidad par: promedio de los dos centrales, (' + fmt(sorted[half - 1]) + ' + ' + fmt(sorted[half]) + ') / 2 = ' + fmt(med) },
      { label: 'Moda', text: modes.length ? 'Se repite ' + top + ' veces: ' + modeText : 'Ningún valor se repite más que los otros: no hay moda.' },
      { label: 'Rango', text: 'Mayor menos menor: ' + fmt(sorted[n - 1]) + ' − ' + fmt(sorted[0]) + ' = ' + fmt(range) },
      { label: 'Suma de cuadrados', text: 'Cada dato menos la media, al cuadrado, y se suma: ' + (n <= 6 ? values.map((v) => '(' + fmt(v) + ' − ' + fmt(mean) + ')²').join(' + ') + ' = ' : 'Σ(x − ' + fmt(mean) + ')² = ') + fmt(ss) },
      { label: 'Varianza muestral', text: 's² = ' + fmt(ss) + ' / (' + n + ' − 1) = ' + fmt(varS) + '. Si tus datos son toda la población: σ² = ' + fmt(ss) + ' / ' + n + ' = ' + fmt(varP) },
      { label: 'Desviación estándar', text: 's = √' + fmt(varS) + ' = ' + fmt(sdS) + '. Poblacional: σ = √' + fmt(varP) + ' = ' + fmt(Math.sqrt(varP)) },
      { label: 'Cuartiles', text: 'Mediana de cada mitad: Q1 = ' + fmt(q1) + ', Q3 = ' + fmt(q3) + '. Rango intercuartílico = ' + fmt(clean(q3 - q1)) },
    ],
    result: [['Media', fmt(mean)], ['Mediana', fmt(med)], ['Moda', modeText], ['Desviación (muestra)', fmt(sdS)], ['Varianza (muestra)', fmt(varS)], ['Rango', fmt(range)]],
    spoken: 'Con ' + n + ' datos: la media es ' + fmt(mean) + ', la mediana ' + fmt(med) + ', la moda ' + modeText + ' y la desviación estándar muestral ' + fmt(Number(sdS.toFixed(2))) + '.',
  };
}
