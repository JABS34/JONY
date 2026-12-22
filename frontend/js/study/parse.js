// Entender frases de estudio: materia, tema, cantidad y respuestas habladas. Funciones puras.
import { normalize } from '../core/text.js';
import { numbersInText } from './stats/numbers.js';

// Formas habladas de cada materia fija.
const ALIASES = [
  ['redes', /\bred(?:es)?\b/],
  ['software', /\b(?:desarrollo(?: de)? software|software|programacion)\b/],
  ['uiux', /\b(?:ui ux|uiux|ux|ui|diseno de interfaces|interfaces|usabilidad)\b/],
  ['estadistica', /\b(?:estadistica|probabilidad)\b/],
  ['etica', /\betica\b/],
];
// Primero las materias libres (nombre completo), porque son mas especificas.
export function findSubject(text, subjects) {
  const clean = normalize(text);
  const custom = subjects.filter((s) => s.custom).sort((a, b) => b.name.length - a.name.length)
    .find((s) => { const n = normalize(s.name); return n && (' ' + clean + ' ').includes(' ' + n + ' '); });
  if (custom) return custom.id;
  const hit = ALIASES.find(([, re]) => re.test(clean));
  return hit && subjects.some((s) => s.id === hit[0]) ? hit[0] : null;
}

export function findCount(text, min = 3, max = 15) {
  const m = /\b(\d{1,2})\b/.exec(numbersInText(text));
  return m ? Math.min(max, Math.max(min, Number(m[1]))) : null;
}

// "hazme un quiz de redes sobre subredes" -> "subredes"
export function findTopic(text) {
  const m = /\b(?:sobre|acerca de|del tema(?: de)?)\s+(.+)$/i.exec(String(text).trim());
  return m ? m[1].replace(/[.!?]+$/, '').trim().slice(0, 80) : '';
}

const LETTERS = [
  /^(?:a|ah|ha|uno|1|primera|primero)$/,
  /^(?:b|be|ve|v|dos|2|segunda|segundo)$/,
  /^(?:c|ce|se|tres|3|tercera|tercero)$/,
  /^(?:d|de|cuatro|4|cuarta|cuarto|ultima)$/,
];

// "la b", "opción c", "la segunda" o el texto de la opcion -> indice 0..3, o -1.
export function parseAnswer(text, options) {
  const clean = normalize(text);
  const short = clean.replace(/^(?:(?:creo que|yo digo|digo|elijo|escojo|mi respuesta|respuesta|es|la|el|opcion|letra|numero)\s+)+/, '');
  const byLetter = LETTERS.findIndex((re) => re.test(short));
  if (byLetter >= 0) return byLetter;
  const said = short.replace(/^(?:a|de|en) /, '');
  if (said.length < 2) return -1;
  const norm = options.map(normalize);
  const exact = norm.findIndex((o) => o === short || o === said);
  if (exact >= 0) return exact;
  if (said.length < 4) return -1;
  // Decir parte de la opcion vale si cubre al menos la mitad; asi una palabra suelta de fondo no cuenta como respuesta.
  const count = (x) => x.split(' ').length;
  const has = (big, small) => (' ' + big + ' ').includes(' ' + small + ' ');
  const partial = norm.map((o, i) => (o && ((has(o, said) && count(said) * 2 >= count(o)) || (has(short, o) && count(short) <= count(o) + 3)) ? i : -1)).filter((i) => i >= 0);
  return partial.length === 1 ? partial[0] : -1; // si encaja en varias, mejor preguntar de nuevo
}

// Controles dentro de una practica. Devuelve el nombre de la accion o null.
const CONTROLS = [
  ['stop', /^(?:termina|terminar|acaba|para|parar|deten|sal|salir|cancela|cierra|fin)(?: (?:el|la|las|del|de|con el))?(?: (?:quiz|practica|tarjetas|repaso|examen))?$/],
  ['repeat', /^(?:repite|repitela|repite la pregunta|repetir|otra vez|no te escuche|no escuche|como|dilo de nuevo)$/],
  ['unknown', /^(?:la )?(?:no la sabia|no lo sabia|no me la sabia|no la se|no lo se|no se|paso|ni idea|me equivoque|mal|falle)$/],
  ['known', /^(?:si )?(?:la sabia|lo sabia|me la sabia|la se|lo se|bien|correcto|correcta|acerte|facil)$/],
  ['reveal', /^(?:voltea|voltear|volteala|dame la respuesta|respuesta|muestra la respuesta|muestrame la respuesta|ver respuesta|cual es la respuesta|gira|girala)$/],
  ['next', /^(?:siguiente|la siguiente|siguiente pregunta|siguiente tarjeta|continua|sigue|otra)$/],
];
export function parseControl(text) {
  const clean = normalize(text);
  const hit = CONTROLS.find(([, re]) => re.test(clean));
  return hit ? hit[0] : null;
}
