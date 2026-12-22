// Gestos con la mano: encender o apagar, y lo que hace cada uno segun lo que este abierto.
import { byId, reducedMotion } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as speech from '../core/speech.js';
import * as panels from '../core/panels.js';
import * as show from '../present/present.js';
import * as camera from './camera.js';

export const LABELS = { left: 'Deslizar a la izquierda', right: 'Deslizar a la derecha', up: 'Subir la mano', down: 'Bajar la mano', cover: 'Tapar la cámara' };
const s = { on: false, starting: false, error: '', last: '' };
export const get = () => s;

function changed() {
  byId('stat-camera-row').hidden = !s.on;
  bus.emit('tools-changed');
}

export function act(gesture) {
  s.last = LABELS[gesture];
  byId('stat-camera').textContent = s.last;
  bus.emit('gesture-seen', s.last);
  if (gesture === 'cover') {
    speech.cancel();
    if (!show.isOn()) panels.close();
    return;
  }
  if (show.isOn()) {
    if (gesture === 'left') show.next(); else if (gesture === 'right') show.previous();
    return;
  }
  const panel = document.querySelector('.panel:not([hidden])');
  if (!panel) return;
  if (gesture === 'up' || gesture === 'down') {
    const body = panel.querySelector('.panel-body');
    // Subir la mano empuja la pagina hacia arriba, como en un telefono.
    if (body) body.scrollBy({ top: (gesture === 'up' ? 1 : -1) * body.clientHeight * 0.7, behavior: reducedMotion() ? 'auto' : 'smooth' });
    return;
  }
  const tabs = Array.from(panel.querySelectorAll('[role="tab"]'));
  const at = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
  const target = tabs[at + (gesture === 'left' ? 1 : -1)];
  if (at >= 0 && target) target.click();
}

export async function start(called = false) {
  if (s.on || s.starting) return say('Los gestos ya están activos.', { called });
  Object.assign(s, { starting: true, error: '', last: '' });
  changed();
  try {
    await camera.start({ onGesture: act, onLost: () => { s.on = false; s.error = 'La cámara se desconectó.'; changed(); say(s.error); } });
    s.on = camera.isOn();
  } catch (err) {
    s.error = err.message;
  }
  s.starting = false;
  if (s.on) byId('stat-camera').textContent = 'Activa';
  changed();
  if (!s.on && !s.error) return undefined; // se apago mientras pedia permiso
  return say(s.error || 'Gestos activados. La imagen se analiza aquí mismo: no se graba ni se envía.', { called });
}

export function stop(called = false) {
  camera.stop();
  Object.assign(s, { on: false, starting: false });
  changed();
  return say('Cámara apagada.', { called });
}

export function init() {
  registerIntent({
    id: 'gestures-off', group: 'Gestos', title: 'Apagar la cámara', priority: 55, maxWords: 8,
    patterns: [/^(?:apaga|apagar|desactiva|desactivar|quita|cierra|deten)\b.*\b(?:gestos|camara)\b/],
    examples: ['Apaga la cámara', 'Desactiva los gestos'],
    run: ({ called }) => stop(called),
  });
  registerIntent({
    id: 'gestures-on', group: 'Gestos', title: 'Activar los gestos con la mano', priority: 54, maxWords: 8,
    patterns: [/^(?:activa|activar|enciende|encender|prende|usa|quiero usar)\b.*\b(?:gestos|camara)\b/, /^control por gestos$/],
    examples: ['Activa los gestos', 'Enciende la cámara'],
    run: ({ called }) => { bus.emit('open-tools', { tab: 'gestures', quiet: true }); return start(called); },
  });
  window.addEventListener('pagehide', camera.stop);
}
