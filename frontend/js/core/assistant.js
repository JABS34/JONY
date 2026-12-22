// Voz y texto de JONY: escribe el mensaje en pantalla, lo dice en voz alta y lo guarda en el historial.
import { byId, sleep, reducedMotion } from './dom.js';
import { CONFIG } from './config.js';
import { bus } from './bus.js';
import * as speech from './speech.js';
import * as focus from './focus.js';

const history = [];
let token = 0;

export function greetingFor(date = new Date()) {
  const h = date.getHours();
  const part = h >= 5 && h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return part + ', ' + CONFIG.userName + '. Soy ' + CONFIG.assistantName + '. ¿Qué se le ofrece hoy?';
}

// voice: permitir voz en general. called: el mensaje responde a algo que dijiste tu (voz).
// En modo concentracion JONY solo habla en voz alta cuando called es true.
export async function say(text, { voice = true, called = false } = {}) {
  const message = String(text);
  const mine = ++token;
  const line = byId('jony-line');
  byId('jony-live').textContent = message; // lectores de pantalla: el texto completo de una vez
  history.push({ from: 'jony', text: message, at: Date.now() });
  if (history.length > 100) history.shift();

  if (voice && (!focus.isOn() || called)) speech.say(message);
  if (reducedMotion()) {
    line.textContent = message;
    bus.emit('typing', false); // por si venia una respuesta en curso que este mensaje reemplaza
    return;
  }
  line.textContent = '';
  bus.emit('typing', true);
  for (let i = 1; i <= message.length; i++) {
    if (mine !== token) return; // llego otro mensaje: este se abandona
    line.textContent = message.slice(0, i);
    await sleep(CONFIG.typeDelayMs);
  }
  if (mine === token) bus.emit('typing', false);
}

// Muestra un estado breve ("Pensando...") sin guardarlo en el historial ni decirlo en voz alta.
export function showStatus(text) {
  token += 1;
  bus.emit('typing', false); // reemplaza cualquier texto que se estuviera escribiendo (si no, el nucleo se queda en "hablando")
  byId('jony-line').textContent = String(text);
}

// Respuesta que llega por partes (IA): se ve crecer en pantalla y, al terminar, se guarda y se dice en voz alta.
export function startStream({ called = false } = {}) {
  const mine = ++token;
  const line = byId('jony-line');
  line.textContent = '';
  bus.emit('typing', true);
  return {
    update(text) {
      if (mine === token) line.textContent = text;
    },
    finish(text) {
      if (mine !== token) return;
      const message = String(text);
      bus.emit('typing', false);
      line.textContent = message;
      byId('jony-live').textContent = message;
      history.push({ from: 'jony', text: message, at: Date.now() });
      if (history.length > 100) history.shift();
      if (!focus.isOn() || called) speech.say(message);
    },
    abort() {
      if (mine === token) bus.emit('typing', false);
    },
  };
}

export function echoUser(text, source = 'text') {
  const message = String(text);
  byId('user-line').textContent = (source === 'voice' ? 'Tú (voz): ' : 'Tú: ') + message;
  history.push({ from: 'user', text: message, at: Date.now() });
  if (history.length > 100) history.shift();
}

export function sayComingSoon(name, phase, opts) {
  return say(name + ' llega en la Fase ' + phase + '. Por ahora puedo mostrarte tu portafolio o el estado del sistema.', opts);
}

// Abre un modulo por evento; si el modulo no cargo, avisa en vez de quedarse callado.
export function openModule(eventName, data) {
  if (bus.has(eventName)) {
    bus.emit(eventName, data);
    return true;
  }
  say('Ese módulo no está disponible ahora. Abre el diagnóstico para ver qué falló.', data);
  return false;
}

export function lastJonyMessage() {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].from === 'jony') return history[i].text;
  return '';
}

export function getHistory() {
  return history.slice();
}
