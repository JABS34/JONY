// Voz de JONY (sintesis del navegador). La escucha por microfono llega en la Fase 2.
import { bus } from './bus.js';
import * as sound from './sound.js';
import { splitForSpeech } from './text-chunks.js';

const supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const PREFERRED = ['es-EC', 'es-MX', 'es-US', 'es-419', 'es-CO', 'es-AR', 'es-ES'];

let voice = null;
let pending = null; // texto que el navegador no dejo decir sin un gesto previo
let seq = 0;        // identifica la frase vigente (evita eventos de frases canceladas)

function pickVoice() {
  const voices = window.speechSynthesis.getVoices().filter((v) => /^es(-|_|$)/i.test(v.lang));
  if (!voices.length) { voice = null; return; }
  for (const lang of PREFERRED) {
    const found = voices.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
    if (found) { voice = found; return; }
  }
  voice = voices[0];
}

function flushPending() {
  if (!pending) return;
  const text = pending;
  pending = null;
  say(text);
}

export function isSupported() {
  return supported;
}

export function init() {
  if (!supported) throw new Error('La voz de JONY no esta disponible en este navegador');
  pickVoice();
  window.speechSynthesis.addEventListener('voiceschanged', pickVoice);
  bus.on('mute-changed', (isMuted) => { if (isMuted) cancel(); });
  window.addEventListener('pointerdown', flushPending, { once: true });
  window.addEventListener('keydown', flushPending, { once: true });
  window.addEventListener('pagehide', cancel);
}

export function cancel() {
  if (!supported) return;
  pending = null;
  seq += 1;
  window.speechSynthesis.cancel();
  bus.emit('speaking', false);
}

export function say(text) {
  if (!supported || sound.isMuted() || !text) return;
  const chunks = splitForSpeech(text);
  if (!chunks.length) return;
  const mine = ++seq;
  window.speechSynthesis.cancel();
  chunks.forEach((chunk, i) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = voice ? voice.lang : 'es-ES';
    if (voice) utterance.voice = voice;
    utterance.rate = 1.02;
    utterance.pitch = 0.9;
    if (i === 0) utterance.onstart = () => { if (mine === seq) bus.emit('speaking', true); };
    if (i === chunks.length - 1) utterance.onend = () => { if (mine === seq) bus.emit('speaking', false); };
    utterance.onerror = (event) => {
      if (mine !== seq) return; // frase cancelada por otra mas nueva
      bus.emit('speaking', false);
      if (event.error === 'not-allowed') pending = String(text); // se dira al primer clic o tecla
    };
    window.speechSynthesis.speak(utterance);
  });
}
