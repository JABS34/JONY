// Practica en curso: une el motor (session.js) con la voz, la pantalla y el servidor.
// Manos libres: si empezaste o respondiste por voz, JONY lee todo y pasa solo a la siguiente.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import * as sound from '../core/sound.js';
import { logError } from '../core/registry.js';
import { registerIntent } from '../core/intents.js';
import * as capture from '../core/voice-capture.js';
import * as state from './state.js';
import { createSession, feedbackSpeech, finalSpeech, questionSpeech } from './session.js';
import { findCount, findSubject, findTopic, parseAnswer, parseControl } from './parse.js';

let session = null;
let handsFree = false;
let last = null;      // { item, answered }: lo que se muestra encima de la pregunta siguiente
let loading = false;
let error = '';
let request = null;
let recorded = false;

const changed = () => bus.emit('practice-changed');
export const get = () => ({ session, handsFree, last, loading, error });

const speak = (text) => say(text, { called: handsFree });

function listen() {
  if (handsFree && session && !session.finished) {
    capture.start({ id: 'practice', status: session.kind === 'quiz' ? 'Di A, B, C o D (o «termina el quiz»)' : 'Di «respuesta», «la sabía» o «no la sabía»', onText: hear });
  } else capture.stop('practice');
}

export async function start({ subject, kind = 'quiz', count = 5, topic = '', called = false }) {
  if (request) request.abort();
  const mine = new AbortController();
  request = mine;
  session = null; last = null; error = ''; loading = true; recorded = false; handsFree = called;
  capture.stop('practice');
  changed();
  if (called) say('Preparando ' + (kind === 'quiz' ? 'un quiz' : 'tarjetas') + ' de ' + state.nameOf(subject) + '.', { called });
  try {
    const body = { subject, kind, count };
    if (topic) body.topic = topic;
    const json = await state.generate(body, mine.signal);
    if (request !== mine) return;
    session = createSession({ ...json, topic });
    loading = false;
    changed();
    listen();
    speak((session.notice ? session.notice + ' ' : '') + questionSpeech(session));
  } catch (err) {
    if (request !== mine) return;
    loading = false;
    error = (err && err.message) || 'No pude preparar la práctica.';
    sound.play('error');
    changed();
    speak(error);
  }
}

function record() {
  const done = session.index + (session.answered ? 1 : 0);
  if (recorded || !done) return;
  recorded = true;
  state.addResult({ subject: session.subject, kind: session.kind, correct: session.correct, total: done })
    .catch((err) => logError('estudio', 'No se guardó el resultado: ' + ((err && err.message) || '')));
}

// Avanza y devuelve lo que hay que decir a continuacion.
function advance() {
  session.next();
  if (!session.finished) return questionSpeech(session);
  record();
  capture.stop('practice');
  return finalSpeech(session);
}

export function answer(choice, { voice = false } = {}) {
  if (!session || session.finished) return;
  if (voice && !handsFree) { handsFree = true; listen(); }
  const item = session.item;
  const result = session.answer(choice);
  if (!result) return;
  sound.play(result.ok ? 'online' : 'error');
  last = { item, answered: result };
  let text = feedbackSpeech(item, result);
  if (handsFree) text += ' ' + advance();
  changed();
  speak(text);
}

export function next() {
  if (!session || session.finished || !session.answered) return;
  last = null;
  const text = advance();
  changed();
  speak(text);
}

export function reveal() {
  if (!session || !session.reveal()) return;
  changed();
  speak(session.item.back + (handsFree ? ' ¿La sabías?' : ''));
}

export function grade(ok) {
  if (!session || session.finished) return;
  if (!session.revealed) { reveal(); return; }
  if (!session.grade(ok)) return;
  sound.play(ok ? 'online' : 'ping');
  const text = advance(); // en tarjetas ya viste la respuesta: se pasa directo a la siguiente
  changed();
  speak(text);
}

// Cierra la practica. Si ya respondiste algo, ese avance se guarda.
export function stop({ silent = false } = {}) {
  if (request) request.abort();
  request = null;
  capture.stop('practice');
  const had = session && !session.finished;
  if (had) record();
  const summary = had ? 'Práctica terminada. Llevabas ' + session.correct + ' de ' + (session.index + (session.answered ? 1 : 0)) + '.' : 'Listo.';
  session = null; last = null; loading = false; error = '';
  changed();
  if (!silent) speak(summary);
}

export function retryMissed() {
  if (!session || !session.missed.length) return;
  session = createSession({ subject: session.subject, kind: session.kind, items: session.missed, source: session.source });
  recorded = true; // un repaso de falladas no cuenta para tus promedios
  last = null;
  changed();
  listen();
  speak(questionSpeech(session));
}

// Lo que dices (o escribes) durante la practica. -> true si se entendio como respuesta o control.
function hear(text, { voice = true } = {}) {
  if (!session || session.finished) return false;
  if (voice && !handsFree) { handsFree = true; listen(); }
  const control = parseControl(text);
  if (!control) {
    const choice = session.kind === 'quiz' ? parseAnswer(text, session.item.options) : -1;
    if (choice < 0) return false;
    answer(choice);
    return true;
  }
  if (control === 'stop') stop();
  else if (control === 'repeat') speak(questionSpeech(session));
  else if (control === 'next') { if (session.answered) next(); else if (session.kind === 'quiz') answer(-1); else grade(false); }
  else if (session.kind === 'quiz') { if (control === 'unknown' || control === 'reveal') answer(-1); else return false; }
  else if (control === 'reveal') reveal();
  else grade(control === 'known');
  return true;
}

const understood = (clean) => {
  if (!session || session.finished || byId('panel-study').hidden) return false;
  return parseControl(clean) !== null || (session.kind === 'quiz' && parseAnswer(clean, session.item.options) >= 0);
};

async function startFromText({ text, clean, called }) {
  try { await state.load(); } catch (err) { return say(err.message, { called }); }
  const { subjects } = state.get();
  const kind = /\b(?:tarjetas?|flashcards?|fichas?)\b/.test(clean) ? 'cards' : 'quiz';
  const topic = findTopic(text);
  const before = topic ? text.slice(0, text.length - topic.length) : text;
  const subject = findSubject(before, subjects) || (topic && findSubject(topic, subjects));
  bus.emit('open-study', { tab: 'practice', kind, quiet: true });
  if (!subject) {
    return say('¿De qué materia? Tengo ' + subjects.map((s) => s.name).join(', ') + '. Di, por ejemplo: «' + (kind === 'quiz' ? 'quiz' : 'tarjetas') + ' de redes».', { called });
  }
  return start({ subject, kind, count: findCount(before) || 5, topic, called });
}

export function init() {
  registerIntent({
    id: 'practice-answer', group: 'Estudio', title: 'Responder durante un quiz o con tarjetas', priority: 90, maxWords: 14,
    when: understood, patterns: [/./],
    examples: ['La B', 'No sé', 'Repite la pregunta', 'Voltea', 'La sabía', 'Termina el quiz'],
    run: ({ text, called }) => { hear(text, { voice: called }); },
  });
  registerIntent({
    id: 'practice-start', group: 'Estudio', title: 'Practicar con un quiz o tarjetas', priority: 32, maxWords: 18,
    patterns: [
      /^(?:(?:hazme|haz|dame|ponme|pon|quiero|empieza|empecemos|vamos con|iniciar?|inicia|preparame|prepara|genera|generame|practiquemos|practicar|practica|repasemos|repasar)\s+)?(?:con\s+)?(?:un |una |el |las |unas |\d+ )?(?:mini )?(?:quiz|cuestionario|examen de practica|tarjetas?|flashcards?|fichas de estudio)\b/,
      /^(?:hazme|ponme|dame) (?:\w+ )?preguntas (?:de|sobre)\b/,
    ],
    examples: ['Hazme un quiz de redes', 'Quiz de 10 preguntas de ética', 'Tarjetas de UX sobre accesibilidad'],
    run: startFromText,
  });
  bus.on('panel-closed', () => capture.stop('practice')); // al cerrar el panel, el microfono vuelve a lo normal
  bus.on('study-practice-visible', listen);
}
