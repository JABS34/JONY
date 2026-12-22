// Utilidades para sacar titulos y buscar elementos a partir de frases habladas. Funciones puras.
import { alignNormalize } from '../voice/wake.js';
import { parseWhen } from './dates.js';

const MAX_TITLE = 200;

// Prefijos de las ordenes (se aplican al texto normalizado; el titulo se corta del original).
export const TASK_PREFIX = /^(?:(?:agrega|agregame|anade|anademe|crea|creame|apunta|apuntame|anota|anotame|pon|ponme|nueva)(?:\s+|$))?(?:(?:una|la|otra|esta|mi|un)(?:\s+|$))?(?:nueva(?:\s+|$))?(?:tarea(?:\s+|$))?(?:que(?:\s+|$)|de(?:\s+|$)|para(?:\s+|$))?/;
export const TENGO_QUE_PREFIX = /^tengo que(?:\s+|$)/;
export const REMINDER_PREFIX = /^(?:(?:recuerdame|avisame|ponme|crea|creame|agrega|agregame|anade|anademe|programa|programame)(?:\s+|$))?(?:(?:un|el|otro)(?:\s+|$))?(?:recordatorio(?:\s+|$))?(?:de(?:\s+|$)|para(?:\s+|$)|que(?:\s+|$))?/;
export const HABIT_PREFIX = /^(?:(?:nuevo|crea|creame|agrega|agregame|anade|anademe|empieza|quiero|crear|tener|iniciar)(?:\s+|$))*(?:(?:un|el|mi)(?:\s+|$))?(?:nuevo(?:\s+|$))?(?:habito(?:\s+|$))?(?:de(?:\s+|$)|para(?:\s+|$)|llamado(?:\s+|$))?/;

// Quita rangos [inicio, fin) del texto original.
export function removeSpans(text, spans) {
  const sorted = spans.slice().sort((x, y) => x[0] - y[0]);
  let out = '';
  let cursor = 0;
  for (const [s, e] of sorted) {
    if (s > cursor) out += text.slice(cursor, s);
    cursor = Math.max(cursor, e);
  }
  return out + text.slice(cursor);
}

const EDGE_WORDS = '(?:para|de|del|el|la|los|las|en|a|al|que|y|por|hoy|este|esta|un|una|con|favor|por favor|mi|mis)';
const LEADING = new RegExp('^(?:' + EDGE_WORDS + ')\\s+', 'i');
const TRAILING = new RegExp('\\s+(?:' + EDGE_WORDS + ')$', 'i');

// Limpia una frase hablada: sin signos sobrantes ni conectores en los bordes (conserva mayusculas y tildes).
export function cleanPhrase(raw) {
  let s = String(raw).replace(/[¿?¡!"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 6; i++) {
    const before = s;
    s = s.replace(LEADING, '').replace(TRAILING, '').replace(/^[,.;:\s-]+|[,.;:\s-]+$/g, '').trim();
    if (s === before) break;
  }
  return s.slice(0, MAX_TITLE).trim();
}

// Igual que cleanPhrase, pero con la primera letra en mayuscula (para titulos).
export function cleanTitle(raw) {
  const s = cleanPhrase(raw);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

// Quita el prefijo de la orden (segun una regex sobre el texto normalizado) y las expresiones de fecha/hora.
// -> { title, when }
export function extractTitle(text, prefixRe, now = new Date()) {
  const aligned = alignNormalize(text);
  const m = prefixRe ? prefixRe.exec(aligned) : null;
  const cut = m ? m[0].length : 0;
  const rest = text.slice(cut);
  const when = parseWhen(rest, now);
  return { title: cleanTitle(removeSpans(rest, when.spans)), when };
}

// ---------- Buscar un elemento por lo que dijiste ----------
const STOP = new Set((
  'el la los las un una unos unas de del al a en con por para que y o mi mis tu su sus lo le se me te hoy ya ' +
  'tarea tareas habito habitos recordatorio recordatorios hecha hecho completada completado terminada terminado ' +
  'marca marcar completa completar tacha tachar borra borrar elimina eliminar quita quitar cancela cancelar ' +
  'este esta eso esto lista listo como pendiente favor'
).split(' '));

const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

export function queryTokens(query) {
  return words(query).filter((w) => !STOP.has(w));
}

function wordMatches(token, itemWord) {
  return itemWord.startsWith(token) || (itemWord.length >= 4 && token.startsWith(itemWord));
}

// -> { item, score } | { ambiguous: [item, item] } | null
export function findBest(items, query, getText) {
  const tokens = queryTokens(query);
  if (!tokens.length) return null;
  const scored = [];
  for (const item of items) {
    const itemWords = words(getText(item));
    const hits = tokens.filter((t) => itemWords.some((w) => wordMatches(t, w))).length;
    if (hits) scored.push({ item, score: hits / tokens.length });
  }
  scored.sort((x, y) => y.score - x.score);
  if (!scored.length || scored[0].score < 0.5) return null;
  if (scored.length > 1 && scored[1].score === scored[0].score) {
    return { ambiguous: scored.filter((s) => s.score === scored[0].score).slice(0, 3).map((s) => s.item) };
  }
  return scored[0];
}

export function joinList(items) {
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1];
}

export function plural(n, one, many) {
  return n + ' ' + (n === 1 ? one : many);
}

// ---------- Habitos y busquedas ----------
const WORD_DIGITS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7 };
const RE_GOAL = /\b(\d|un|una|uno|dos|tres|cuatro|cinco|seis|siete) veces? (?:por|a la|cada) semana\b/;
const RE_DAILY = /\b(?:todos los dias|cada dia|diario|diariamente)\b/;

// "crea un habito de leer 3 veces por semana" -> { name: 'Leer', goal: 3 }
export function extractHabit(text) {
  const aligned = alignNormalize(text);
  const m = HABIT_PREFIX.exec(aligned);
  const rest = text.slice(m ? m[0].length : 0);
  const a = alignNormalize(rest);
  const spans = [];
  let goal = 7;
  let g = RE_GOAL.exec(a);
  if (g) {
    const n = /^\d$/.test(g[1]) ? Number(g[1]) : WORD_DIGITS[g[1]];
    if (n >= 1 && n <= 7) goal = n;
    spans.push([g.index, g.index + g[0].length]);
  } else if ((g = RE_DAILY.exec(a))) {
    spans.push([g.index, g.index + g[0].length]);
  }
  return { name: cleanTitle(removeSpans(rest, spans)), goal };
}

const SEARCH_SCOPE = /\b(?:en (?:mis|mi) (?:cosas|notas|tareas|habitos|agenda|datos|recuerdos|recordatorios|proyectos|portafolio|memoria)|en todo)\b/;
const SEARCH_VERB = /^(?:busca|buscame|buscar|encuentra|encuentrame|busqueda)(?:\s+|$)/;

// "busca redes en mis tareas" -> 'redes'
export function extractSearchQuery(text) {
  const a = alignNormalize(text);
  const spans = [];
  const v = SEARCH_VERB.exec(a);
  if (v) spans.push([0, v[0].length]);
  const sc = SEARCH_SCOPE.exec(a);
  if (sc) spans.push([sc.index, sc.index + sc[0].length]);
  return cleanPhrase(removeSpans(text, spans)).slice(0, 100);
}
