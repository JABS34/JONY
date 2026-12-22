'use strict';
// Resumen sin IA: elige las frases con las palabras mas repetidas del texto y las deja en su orden original.
const { fold } = require('./validate');

const STOP = new Set(('a al algo ante antes asi aun aunque bajo bien cada casi como con contra cual cuales cuando de del desde donde dos e el ella ellas ellos en entre era eran es esa esas ese eso esos esta estan estas este esto estos fue fueron ha han hasta hay la las le les lo los mas me mi mientras muy nada ni no nos o otra otras otro otros para pero poco por porque pues que quien se segun ser si sin sobre solo son su sus tal tambien tan tanto te tiene tienen toda todas todo todos tras tu un una unas uno unos y ya').split(' '));

const wordsOf = (s) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));

function sentencesOf(text) {
  return String(text)
    .split(/\n+/)
    .flatMap((line) => line.match(/.+?(?:[.!?…]+(?=\s|$)|$)/g) || [])
    .map((s) => s.replace(/^\s*[-•*]\s+/, '').replace(/\s+/g, ' ').trim())
    .filter((s) => wordsOf(s).length >= 3);
}

function summarizeLocally(text, max = 6) {
  const sentences = sentencesOf(text);
  if (!sentences.length) return String(text).replace(/\s+/g, ' ').trim().slice(0, 600);
  const freq = new Map();
  for (const w of wordsOf(text)) freq.set(w, (freq.get(w) || 0) + 1);
  const seen = new Set();
  const scored = sentences.map((s, index) => {
    const words = new Set(wordsOf(s));
    let total = 0;
    for (const w of words) total += freq.get(w) || 0;
    // La raiz evita que ganen solo las frases largas; la primera frase suele presentar el tema.
    return { s, index, score: (total / Math.sqrt(words.size)) * (index === 0 ? 1.3 : 1) };
  }).filter(({ s }) => { const k = fold(s); if (seen.has(k)) return false; seen.add(k); return true; });
  const keep = Math.min(max, Math.max(1, Math.ceil(scored.length / 3)));
  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, keep)
    .sort((a, b) => a.index - b.index)
    .map(({ s }) => '- ' + (s.length > 400 ? s.slice(0, 397).trimEnd() + '…' : s))
    .join('\n');
}

module.exports = { summarizeLocally, sentencesOf };
