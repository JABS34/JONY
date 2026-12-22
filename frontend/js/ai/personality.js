// Personalidades de JONY (formal, amigo, Stark), cambiables por voz o desde el panel de memoria.
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as state from './state.js';

export const CONFIRM = {
  formal: 'Entendido. Personalidad formal activada.',
  amigo: '¡Va! Ahora hablamos como amigos.',
  stark: 'Modo Stark activado. Prepárese para mi encanto insoportable, jefe.',
};
const NAMES = { formal: 'formal', amigo: 'amigo', stark: 'Stark' };

function styleFrom(clean) {
  if (/stark|sarcas/.test(clean)) return 'stark';
  if (/formal|profesional|serio/.test(clean)) return 'formal';
  if (/amig|casual|cercan/.test(clean)) return 'amigo';
  return null;
}

export async function setPersonality(id, called) {
  try {
    await state.update({ personality: id });
    return say(CONFIRM[id], { called });
  } catch (err) {
    return say(err.message || 'No pude cambiar la personalidad.', { called });
  }
}

export function init() {
  registerIntent({
    id: 'personality-set', group: 'Personalidad', title: 'Cambiar de personalidad', priority: 25, maxWords: 8,
    patterns: [
      /\b(modo|personalidad|estilo|tono)\b.*\b(formal|profesional|serio|amigo|amigable|casual|cercano|stark|sarcastico|sarcasmo)\b/,
      /\b(habla|hablame|ponte|cambia|cambiar|actua)\b.*\b(formal|profesional|serio|amigo|amigable|casual|cercano|stark|sarcastico)\b/,
      /\b(se|ser)\s+(mas|un poco mas|mucho mas)\s+(formal|amigable|casual|sarcastico|serio)\b/,
    ],
    examples: ['Modo Stark', 'Personalidad formal', 'Háblame como amigo'],
    run: ({ clean, called }) => {
      const id = styleFrom(clean);
      return id ? setPersonality(id, called) : say('No reconocí esa personalidad. Tengo formal, amigo y Stark.', { called });
    },
  });
  registerIntent({
    id: 'personality-which', group: 'Personalidad', title: 'Saber qué personalidad tengo', priority: 25, maxWords: 8,
    patterns: [/\b(que|cual) (personalidad|estilo|modo) (tienes|usas|tiene)\b/, /\bcomo estas hablando\b/],
    examples: ['Qué personalidad tienes'],
    run: ({ called }) => say('Ahora estoy en modo ' + (NAMES[state.get().personality] || 'amigo') + '.', { called }),
  });
}
