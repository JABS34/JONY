// Convierte lo dictado en texto: signos hablados, parrafos, titulos y mayusculas. Funcion pura.
import { normalize } from '../core/text.js';

const CONTROLS = [
  ['stop', /^(?:termina|terminar|fin|para|deten|detener|acaba|cierra)(?: (?:el|de|del|la))?(?: (?:dictado|dictar|documento))$/],
  ['undo', /^(?:borra|elimina|quita|deshaz) (?:eso|esto|lo ultimo|la ultima frase|la ultima parte)$/],
  ['read', /^(?:lee|leeme|repite) (?:lo que llevo|el documento|lo dictado|lo ultimo)$/],
];
export function dictationControl(text) {
  const clean = normalize(text);
  const hit = CONTROLS.find(([, re]) => re.test(clean));
  return hit ? hit[0] : null;
}

// Los signos se marcan con caracteres reservados y luego se pegan a la palabra que toca.
const SPOKEN = [
  [/\s*\bpunto (?:y )?aparte\b\.?/gi, '.\n'], [/\s*\bpunto y seguido\b\.?/gi, '.'], [/\s*\bpunto y coma\b\.?/gi, ';'], [/\s*\bpunto final\b\.?/gi, '.'],
  [/\s*\bdos puntos\b\.?/gi, ':'], [/\s*\bpuntos suspensivos\b\.?/gi, '…'], [/\s*\b(?:nueva l[ií]nea|nuevo p[aá]rrafo|salto de l[ií]nea)\b\.?/gi, '\n'],
  [/\s*(?<![\p{L}-])coma(?![\p{L}-])/giu, ','], [/\babr(?:e|ir) par[eé]ntesis\s*/gi, '('], [/\s*\bcierra(?:r)? par[eé]ntesis\b/gi, ')'],
  [/\babr(?:e|ir) comillas\s*/gi, '«'], [/\s*\bcierra(?:r)? comillas\b/gi, '»'],
  [/\babr(?:e|ir) interrogaci[oó]n\s*/gi, '¿'], [/\s*\bcierra(?:r)? interrogaci[oó]n(?![\p{L}])/giu, '?'],
  [/\s+punto$/gi, '.'], [/\s+punto(?=\s+[A-ZÁÉÍÓÚÑ])/g, '.'],
];

export function appendDictation(current, spoken) {
  let s = String(spoken).trim();
  if (!s) return current;
  const title = /^(?:nuevo )?(t[ií]tulo|subt[ií]tulo)\s*:?\s+(.+)$/i.exec(s);
  const base = current.replace(/[ \t]+$/, '');
  if (title) {
    const text = title[2].trim().replace(/[.,]$/, '');
    return (base ? base.replace(/\n*$/, '\n') : '') + (/^sub/i.test(title[1]) ? '## ' : '# ') + text.charAt(0).toUpperCase() + text.slice(1) + '\n';
  }
  const bullet = /^(?:vi[nñ]eta|punto de lista)\s*:?\s+(.+)$/i.exec(s);
  if (bullet) s = bullet[1];
  for (const [re, sign] of SPOKEN) s = s.replace(re, sign);
  const glue = bullet ? (base ? base.replace(/\n*$/, '\n') : '') + '- ' : base && !/[\n(«¿]$/.test(base) && !/^[.,;:…)»?\n]/.test(s) ? base + ' ' : base;
  // Mayuscula al empezar, tras punto y tras salto de linea.
  s = s.replace(/ *\n+ */g, '\n');
  if (/\n$/.test(glue)) s = s.replace(/^\n/, '');
  if (bullet) s = s.charAt(0).toUpperCase() + s.slice(1);
  const joined = glue + s;
  const from = Math.max(0, glue.length - 2);
  const out = joined.slice(0, from) + joined.slice(from).replace(/(^|[.!?…]\s+|\n\s*(?:- )?|\n#{1,2} |¿)(\p{Ll})/gu, (m, a, b, at) => (at === 0 && a === '' && from > 0 ? m : a + b.toUpperCase()));
  return out + (bullet ? '\n' : '');
}
