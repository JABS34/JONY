// Controla el microfono: boton, estados visibles, "Oye JONY" y envio de ordenes al registro de intenciones.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { CONFIG } from '../core/config.js';
import { say } from '../core/assistant.js';
import { registerIntent, dispatch } from '../core/intents.js';
import * as speech from '../core/speech.js';
import * as sound from '../core/sound.js';
import * as store from '../core/storage.js';
import { createRecognizer, isSupported } from './recognizer.js';
import { extractCommand } from './wake.js';
import * as capture from '../core/voice-capture.js';

const STATUS = {
  off: 'Micrófono apagado',
  wake: 'Di «Oye JONY» y tu orden',
  awake: 'Te escucho…',
  paused: 'JONY está hablando…',
  processing: 'Procesando…',
  error: 'Micrófono con problemas',
};
const LABEL = {
  off: 'Activar micrófono',
  wake: 'Apagar micrófono (escuchando «Oye JONY»)',
  awake: 'Apagar micrófono (te estoy escuchando)',
  paused: 'Apagar micrófono',
  processing: 'Apagar micrófono',
  error: 'Reintentar micrófono',
};
const FATAL_TEXT = {
  denied: 'No tengo permiso para usar el micrófono. Permítelo en el candado de la barra de direcciones y vuelve a activarlo.',
  'no-mic': 'No encuentro un micrófono conectado.',
  network: 'El reconocimiento de voz del navegador necesita internet y no pudo conectarse.',
  lang: 'El navegador no admite el idioma de reconocimiento configurado.',
  unstable: 'El reconocimiento de voz se detiene solo. Prueba cerrando otras pestañas que usen el micrófono.',
};

let rec = null;
let btn = null;
let statusEl = null;
let state = 'off';
let enabled = false;
let speaking = false;
let awakeUntil = 0;
let awakeTimer = 0;
let processingTimer = 0;
let armAfterSpeech = false;
let aiThinking = false;
let armGuard = 0;

function setState(next, detail) {
  state = next;
  btn.dataset.state = next;
  btn.setAttribute('aria-pressed', String(enabled));
  btn.setAttribute('aria-label', LABEL[next]);
  const cap = next === 'awake' ? capture.active() : null;
  statusEl.textContent = detail || (cap && cap.status) || STATUS[next];
  bus.emit('listening', next === 'awake');
  bus.emit('thinking', next === 'processing');
}

function idleState() {
  if (!enabled) return 'off';
  if (speaking) return 'paused';
  return capture.active() || Date.now() < awakeUntil ? 'awake' : 'wake';
}

function armAwake() {
  awakeUntil = Date.now() + CONFIG.awakeMs;
  clearTimeout(awakeTimer);
  awakeTimer = setTimeout(() => { if (enabled && !speaking && state === 'awake') setState(idleState()); }, CONFIG.awakeMs + 50);
  if (enabled && !speaking) setState('awake');
}

function clearAwake() {
  awakeUntil = 0;
  clearTimeout(awakeTimer);
}

// Dice algo "llamado" y deja a JONY escuchando la orden cuando termine de hablar.
function promptThenListen(text) {
  const willSpeak = speech.isSupported() && !sound.isMuted();
  armAfterSpeech = willSpeak;
  say(text, { called: true });
  if (!willSpeak) armAwake();
}

function onFinal(text) {
  if (!enabled) return;
  const awake = Date.now() < awakeUntil;
  const heard = extractCommand(text);
  let command;
  const cap = capture.active();
  if (cap && !heard.woke) { cap.onText(text); return; } // quiz o dictado en curso
  if (heard.woke) command = heard.command;
  else if (awake) command = heard.command;
  else return; // conversacion de fondo: se ignora, no se guarda ni se muestra

  clearAwake();
  if (!command) {
    promptThenListen('Dime.');
    return;
  }
  setState('processing');
  clearTimeout(processingTimer);
  processingTimer = setTimeout(() => { if (enabled && state === 'processing' && !aiThinking) setState(idleState()); }, 1200);
  dispatch(command, { source: 'voice' }).catch(() => {});
}

function onInterim(text) {
  if (enabled && state === 'awake') statusEl.textContent = 'Escuchando: ' + text.slice(0, 80);
}

function onFatal(code) {
  enabled = false;
  store.set('mic', '0');
  clearAwake();
  const message = FATAL_TEXT[code] || 'No pude usar el micrófono.';
  setState('error', message);
  say(message);
}

function enable({ announce }) {
  if (enabled) return;
  if (!isSupported()) { say('Tu navegador no tiene reconocimiento de voz. Usa Chrome o Edge.'); return; }
  enabled = true;
  store.set('mic', '1');
  rec.start();
  setState('wake');
  if (!announce) return;
  const first = store.get('mic-notice') !== '1';
  store.set('mic-notice', '1');
  promptThenListen(first
    ? 'Micrófono activado. Di «Oye JONY» y tu orden. Mientras esté activo, el navegador envía el audio a su servicio de voz.'
    : 'Te escucho.');
}

function disable() {
  enabled = false;
  store.set('mic', '0');
  armAfterSpeech = false;
  clearAwake();
  clearTimeout(processingTimer);
  rec.stop();
  setState('off');
}

function toggle() {
  if (enabled) { disable(); say('Micrófono apagado.', { called: true }); } else enable({ announce: true });
}

// La IA (u otro modulo) espera una respuesta tuya: deja el microfono atento sin pedirte "Oye JONY" otra vez.
function expectReply() {
  if (!enabled) return;
  const willSpeak = speech.isSupported() && !sound.isMuted();
  armAfterSpeech = willSpeak;
  clearTimeout(armGuard);
  if (!willSpeak) { armAwake(); return; }
  // Si por algun motivo JONY no llega a hablar, igual se abre la ventana de atencion.
  armGuard = setTimeout(() => { if (armAfterSpeech && !speaking) { armAfterSpeech = false; armAwake(); } }, 20000);
}

function onAiThinking(value) {
  aiThinking = Boolean(value);
  if (!enabled) return;
  if (aiThinking) {
    clearTimeout(processingTimer);
    setState('processing', 'Pensando…');
  } else if (state === 'processing') {
    setState(idleState());
  }
}

function onSpeaking(value) {
  speaking = Boolean(value);
  if (!enabled) return;
  if (speaking) {
    setState('paused');
    rec.pause(); // JONY no debe escucharse a si mismo
    return;
  }
  setTimeout(() => {
    if (!enabled || speaking) return;
    rec.resume();
    if (armAfterSpeech) { armAfterSpeech = false; armAwake(); } else setState(idleState());
  }, 350);
}

function registerIntents() {
  registerIntent({
    id: 'mic-off', group: 'Voz', title: 'Apagar el micrófono', priority: 30, maxWords: 8,
    patterns: [/\b(deja(r)? de escuchar|no me escuches|(apaga|apagar|desactiva|desactivar|silencia|silenciar|cierra) (el )?microfono)\b/],
    examples: ['Deja de escuchar', 'Apaga el micrófono'],
    run: ({ called }) => { if (enabled) disable(); return say('Micrófono apagado.', { called }); },
  });
  registerIntent({
    id: 'mic-on', group: 'Voz', title: 'Encender el micrófono', priority: 30, maxWords: 8,
    patterns: [/\b(escuchame|empieza a escuchar|(activa|activar|enciende|encender|prende|prender) (el )?microfono)\b/],
    examples: ['Escúchame', 'Activa el micrófono'],
    run: ({ called }) => {
      if (enabled) return say('Ya te estoy escuchando.', { called });
      enable({ announce: true });
    },
  });
}

export function init() {
  btn = byId('btn-mic');
  statusEl = byId('mic-status');
  registerIntents();
  bus.on('mic-toggle', toggle);
  bus.on('mic-request', () => { if (rec) enable({ announce: false }); }); // un modo manos libres necesita el microfono

  if (!isSupported()) {
    btn.disabled = true;
    btn.setAttribute('aria-label', 'Micrófono no disponible en este navegador');
    statusEl.textContent = 'Tu navegador no tiene reconocimiento de voz (usa Chrome o Edge).';
    return;
  }

  rec = createRecognizer({ lang: CONFIG.recognitionLang, onFinal, onInterim, onFatal });
  btn.addEventListener('click', toggle);
  bus.on('speaking', onSpeaking);
  bus.on('expect-reply', expectReply);
  bus.on('ai-thinking', onAiThinking);
  bus.on('capture-changed', () => { if (enabled && !speaking && state !== 'processing') setState(idleState()); });
  setState('off');

  // Si lo dejaste encendido la ultima vez, se reanuda con tu primer toque o tecla (el navegador lo exige).
  if (store.get('mic') === '1') {
    statusEl.textContent = 'Toca cualquier parte para reanudar el micrófono';
    const resume = () => { window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume); if (!enabled) enable({ announce: false }); };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
  }
}
