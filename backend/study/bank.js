'use strict';
// Banco local de preguntas y tarjetas (backend/study/bank/<materia>.json). Funciona sin internet ni IA.
const fs = require('fs');
const path = require('path');
const { quizItem, cardItem, fold } = require('./validate');

const SUBJECTS = Object.freeze([
  { id: 'redes', name: 'Redes' },
  { id: 'software', name: 'Desarrollo de software' },
  { id: 'uiux', name: 'UI/UX' },
  { id: 'estadistica', name: 'Estadística y probabilidad' },
  { id: 'etica', name: 'Ética profesional' },
]);

const cache = new Map();

// Lee y valida una materia. Un elemento mal escrito se descarta con aviso; no tumba a los demas.
function load(id) {
  if (cache.has(id)) return cache.get(id);
  const empty = { quiz: [], cards: [] };
  if (!SUBJECTS.some((s) => s.id === id)) return empty;
  let data = empty;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'bank', id + '.json'), 'utf8').replace(/^\uFEFF/, ''));
    const clean = (list, fn) => (Array.isArray(list) ? list : []).map(fn).filter(Boolean);
    data = { quiz: clean(raw.quiz, quizItem), cards: clean(raw.cards, cardItem) };
    const bad = (raw.quiz || []).length + (raw.cards || []).length - data.quiz.length - data.cards.length;
    if (bad) console.warn('Banco de ' + id + ': se ignoraron ' + bad + ' elemento(s) mal escritos.');
  } catch (err) {
    console.warn('No pude leer el banco de ' + id + ': ' + err.message);
  }
  cache.set(id, data);
  return data;
}

function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function shuffleOptions(item, random) {
  const order = shuffle([0, 1, 2, 3], random);
  return { ...item, options: order.map((i) => item.options[i]), answer: order.indexOf(item.answer) };
}

// -> { items, topicFound }. Si pides un tema, primero van las preguntas que lo mencionan.
function draw(id, kind, count, topic = '', random = Math.random) {
  const all = shuffle(load(id)[kind], random);
  const words = fold(topic).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const hits = words.length ? all.filter((i) => { const t = fold(Object.values(i).flat().join(' ')); return words.every((w) => t.includes(w)); }) : [];
  const items = [...hits, ...all.filter((i) => !hits.includes(i))].slice(0, count);
  return { items: kind === 'quiz' ? items.map((i) => shuffleOptions(i, random)) : items, topicFound: hits.length > 0 };
}

module.exports = { SUBJECTS, load, draw, shuffleOptions };
