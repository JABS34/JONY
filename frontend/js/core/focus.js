// Modo concentracion: sin sonidos, y JONY solo habla en voz alta si lo llamas.
import * as store from './storage.js';
import { bus } from './bus.js';

let on = false;

function apply() {
  document.body.classList.toggle('focus', on);
}

export function init() {
  on = store.get('focus') === '1';
  apply();
}

export function isOn() {
  return on;
}

export function set(value) {
  const next = Boolean(value);
  if (next === on) return false;
  on = next;
  store.set('focus', on ? '1' : '0');
  apply();
  bus.emit('focus-changed', on);
  return true;
}

export function toggle() {
  set(!on);
  return on;
}
