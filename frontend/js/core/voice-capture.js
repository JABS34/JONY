// Escucha continua para modos manos libres (quiz, dictado): mientras hay una captura activa, lo que dices llega
// aqui sin repetir "Oye JONY". Si dices "Oye JONY…", la orden sigue su camino normal.
import { bus } from './bus.js';

let current = null;

// onText(texto) -> true si lo uso; false deja que se ignore como conversacion de fondo.
export function start({ id, status, onText }) {
  current = { id, status, onText };
  bus.emit('capture-changed', true);
}

export function stop(id) {
  if (!current || (id && current.id !== id)) return;
  current = null;
  bus.emit('capture-changed', false);
}

export const active = () => current;
