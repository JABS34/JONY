// Modo concentracion: por boton o por voz.
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as focus from '../core/focus.js';

export function init() {
  registerIntent({
    id: 'focus-off', group: 'Concentración', title: 'Salir del modo concentración', priority: 40, maxWords: 8,
    patterns: [/\b(desactiva|desactivar|apaga|apagar|quita|quitar|sal|salir|termina|terminar|fin)\b.*\b(concentracion|enfoque|no molestar)\b/],
    examples: ['Desactiva el modo concentración', 'Sal del modo concentración'],
    run: ({ called }) => {
      const changed = focus.set(false);
      return say(changed ? 'Modo concentración desactivado.' : 'El modo concentración ya estaba apagado.', { called });
    },
  });
  registerIntent({
    id: 'focus-on', group: 'Concentración', title: 'Activar el modo concentración', priority: 35, maxWords: 8,
    patterns: [/\b(concentracion|enfoque|no molestar)\b/],
    examples: ['Modo concentración', 'Activa el modo concentración'],
    run: ({ called }) => {
      const changed = focus.set(true);
      return say(changed ? 'Modo concentración activado. Solo hablaré cuando me llames.' : 'El modo concentración ya estaba activo.', { called });
    },
  });
  bus.on('focus-toggle', () => focus.toggle());
}
