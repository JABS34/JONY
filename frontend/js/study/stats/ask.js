// De una frase a un calculo: "combinaciones de 10 en 3", "media de 4, 8 y 6", "binomial n 10 p 0.5 k 3".
// Devuelve { op, values } para la pestana, o null si la frase no es de estadistica. Funcion pura.
import { numbersInText, parseList } from './numbers.js';

const NUM = '(-?\\d+(?:[.,]\\d+)?)';
const num = (s) => Number(String(s).replace(',', '.'));
const after = (s, words) => { const m = new RegExp('(?:' + words + ')\\s*(?:es|de|=|:|igual a)?\\s*' + NUM).exec(s); return m ? num(m[1]) : NaN; };
const all = (s) => (s.match(/-?\d+(?:[.,]\d+)?/g) || []).map(num);

// La orden solo salta si, ademas del tema, hay algun numero: «qué es la media» es una pregunta para la IA.
const TOPIC = /\b(?:factorial|permutacion(?:es)?|combinacion(?:es)?|binomial|bayes|normal|media|promedio|mediana|moda|varianza|desviacion|estadistica|probabilidad)\b/;
export const isStatsRequest = (text) => { const s = numbersInText(text); return TOPIC.test(s) && /\d/.test(s) && parseStats(text) !== null; };

export function parseStats(text) {
  const s = numbersInText(text);
  let m;
  if (/\bbayes\b/.test(s)) {
    const n = all(s);
    return { op: 'bayes', values: n.length >= 3 ? { prior: n[0], sens: n[1], falsePos: n[2] } : null };
  }
  if (/\bbinomial\b/.test(s)) {
    let n = after(s, '\\bn\\b|ensayos|intentos');
    let p = after(s, '\\bp\\b|\\bpe\\b|probabilidad');
    let k = after(s, '\\bk\\b|\\bka\\b|\\bx\\b|exitos');
    const list = all(s);
    if (![n, p, k].every(Number.isFinite) && list.length === 3) [n, p, k] = list; // "binomial 10, 0.5, 3"
    const mode = /(?:al|por lo) menos|como minimo|mayor o igual/.test(s) ? 'atLeast' : /como maximo|a lo sumo|menor o igual/.test(s) ? 'atMost' : 'exact';
    return { op: 'binomial', values: [n, p, k].every(Number.isFinite) ? { n, p, k, mode } : null };
  }
  if (/\bnormal\b/.test(s) && /\b(media|desviacion|distribucion|probabilidad)\b/.test(s)) {
    const mean = after(s, 'media');
    const sd = after(s, 'desviacion(?: estandar| tipica)?|sigma');
    let kind = 'less'; let a = NaN; let b = NaN;
    if ((m = new RegExp('entre ' + NUM + '\\s*(?:y|a)\\s*' + NUM).exec(s))) { kind = 'between'; a = num(m[1]); b = num(m[2]); }
    else if ((m = new RegExp('(?:mayor|mas|superior)\\s*(?:que|de|a)?\\s*' + NUM).exec(s))) { kind = 'greater'; a = num(m[1]); }
    else if ((m = new RegExp('(?:menor|menos|inferior)\\s*(?:que|de|a)?\\s*' + NUM).exec(s))) a = num(m[1]);
    const ok = [mean, sd, a].every(Number.isFinite) && (kind !== 'between' || Number.isFinite(b));
    return { op: 'normal', values: ok ? { mean, sd, kind, a, b } : null };
  }
  if (/\bfactorial\b/.test(s)) { const n = all(s); return { op: 'factorial', values: n.length ? { n: n[0] } : null }; }
  if ((m = /\b(permutacion|combinacion)(?:es)?\b/.exec(s))) {
    const n = all(s);
    return { op: m[1] === 'combinacion' ? 'combinations' : 'permutations', values: n.length >= 2 ? { n: n[0], r: n[1] } : null };
  }
  if ((m = /\bprobabilidad de (\d+) (?:entre|en|de|sobre) (\d+)\b/.exec(s))) return { op: 'probability', values: { favorable: num(m[1]), total: num(m[2]) } };
  if ((m = /\b(?:media|promedio|mediana|moda|varianza|desviacion(?: estandar| tipica)?|estadistica)(?: aritmetica)? de(?: los (?:datos|numeros))?\s*:?\s*(-?\d.*)$/.exec(s))) {
    const { values } = parseList(m[1].replace(/[^\d.,;\s-]/g, ' ').trim());
    return { op: 'descriptive', values: values.length > 1 ? { data: values } : null };
  }
  return null;
}
