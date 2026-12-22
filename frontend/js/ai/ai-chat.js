// Cerebro de IA: lo que no es una orden se le pregunta a Claude (via el servidor) y la respuesta llega en streaming.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say, showStatus, startStream } from '../core/assistant.js';
import { setFallback, registerIntent } from '../core/intents.js';
import * as api from '../core/api.js';
import * as sound from '../core/sound.js';
import * as state from './state.js';

let controller = null;

function notReadyMessage(called) {
  const s = state.get();
  if (!s.loaded) return 'No pude consultar el estado de la IA. Comprueba que el servidor esté encendido.';
  const prefix = called ? 'No te entendí. ' : 'Todavía no entiendo eso. ';
  if (!s.configured) {
    return prefix + 'Para conversar necesito la IA: agrega tu clave en el archivo .env (mira el README). Di «ayuda» para ver lo que sí puedo hacer.';
  }
  return prefix + 'La IA está desactivada, así que solo entiendo órdenes. Di «activa la IA» para conversar.';
}

async function ask({ text, called }) {
  const s = state.get();
  if (!s.loaded || !s.configured || !s.ai) {
    sound.play('error');
    return say(notReadyMessage(called), { called });
  }

  if (controller) controller.abort(); // una pregunta nueva reemplaza a la anterior
  const mine = new AbortController();
  controller = mine;
  bus.emit('ai-thinking', true);
  showStatus('Pensando…');

  let stream = null;
  let answer = '';
  try {
    await api.streamChat(text, {
      signal: mine.signal,
      onDelta: (delta) => {
        if (!stream) {
          stream = startStream({ called });
          bus.emit('ai-thinking', false);
        }
        answer = (answer + delta).slice(0, 6000);
        stream.update(answer);
      },
    });
    if (!stream) throw new api.ApiError('La IA no devolvió ninguna respuesta.', 'empty');
    stream.finish(answer);
    if (called) bus.emit('expect-reply'); // seguir la conversacion sin repetir "Oye JONY"
    return undefined;
  } catch (err) {
    if (mine.signal.aborted) return undefined; // otra pregunta tomo el relevo
    if (stream) stream.abort();
    sound.play('error');
    if (err instanceof api.ApiError && ['no_key', 'auth', 'disabled', 'network'].includes(err.code)) state.refresh();
    return say(err instanceof api.ApiError ? err.message : 'Algo salió mal con esa pregunta.', { called });
  } finally {
    if (controller === mine) {
      controller = null;
      bus.emit('ai-thinking', false);
    }
  }
}

async function setAi(enabled, called) {
  try {
    const s = await state.update({ ai: enabled });
    if (enabled) {
      return say(s.configured
        ? 'IA activada. Pregúntame lo que quieras.'
        : 'IA activada, pero todavía falta tu clave en el archivo .env. Mira el README.', { called });
    }
    return say('IA desactivada. Solo entenderé órdenes y nada saldrá de tu computadora.', { called });
  } catch (err) {
    return say(err.message || 'No pude cambiar ese ajuste.', { called });
  }
}

export async function init() {
  await state.refresh();
  setFallback(ask);

  registerIntent({
    id: 'ai-on', group: 'IA', title: 'Activar la IA', priority: 26, maxWords: 8,
    patterns: [/\b(activa|activar|enciende|encender|prende|prender|usa|usar|vuelve a usar)\b.*\b(ia|inteligencia artificial|claude)\b/],
    examples: ['Activa la IA', 'Usa la inteligencia artificial'],
    run: ({ called }) => setAi(true, called),
  });
  registerIntent({
    id: 'ai-off', group: 'IA', title: 'Desactivar la IA (modo local)', priority: 26, maxWords: 8,
    patterns: [/\b(desactiva|desactivar|apaga|apagar|deja de usar|no uses|sin)\b.*\b(ia|inteligencia artificial|claude)\b/, /\b(modo local|solo local)\b/],
    examples: ['Desactiva la IA', 'Modo local'],
    run: ({ called }) => setAi(false, called),
  });
  registerIntent({
    id: 'ai-status', group: 'IA', title: 'Saber si la IA está conectada', priority: 26, maxWords: 8,
    patterns: [/\b(estas conectado|tienes ia|usas ia|que modelo usas|que modelo eres|estado de la ia|funciona la ia)\b/],
    examples: ['Estás conectado', 'Qué modelo usas'],
    run: async ({ called }) => {
      const s = await state.refresh();
      if (!s.loaded) return say('No pude consultar el estado de la IA.', { called });
      if (!s.configured) return say('Todavía no tengo clave de IA: estoy en modo local.', { called });
      return say(s.ai ? 'Estoy conectado a la IA con el modelo ' + s.model + '.' : 'La IA está configurada, pero la tienes desactivada.', { called });
    },
  });

  bus.on('start-chat', () => {
    byId('cmd-input').focus();
    const s = state.get();
    say(s.loaded && s.configured && s.ai
      ? 'Te escucho. Escríbeme tu pregunta, o di «Oye JONY» y pregúntame lo que quieras.'
      : notReadyMessage(false));
  });
}
