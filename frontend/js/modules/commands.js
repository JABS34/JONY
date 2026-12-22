// Ordenes basicas de JONY. Se registran en el registro central (core/intents.js):
// el campo de texto y la voz comparten exactamente estas reglas.
import { byId } from '../core/dom.js';
import { CONFIG } from '../core/config.js';
import { say, sayComingSoon, openModule, lastJonyMessage } from '../core/assistant.js';
import { registerIntent, dispatch } from '../core/intents.js';
import * as sound from '../core/sound.js';
import * as panels from '../core/panels.js';

function fmt(options) {
  try {
    return new Intl.DateTimeFormat('es-EC', options);
  } catch {
    return new Intl.DateTimeFormat('es', options);
  }
}

const OPEN = '(abre|abrir|abreme|muestra|muestrame|mostrar|ver|veo|quiero ver|enseñame|ensename|ve a|ir a|llevame a)';

export function init() {
  // --- Navegacion ---
  registerIntent({
    id: 'open-help', maxWords: 5, group: 'Navegación', title: 'Ver la lista de comandos', priority: 20,
    patterns: [/\b(ayuda|ayudame|comandos|que puedes hacer|que sabes hacer|que haces|opciones|que te puedo decir)\b/],
    examples: ['Ayuda', 'Qué puedes hacer', 'Lista de comandos'],
    run: ({ called }) => openModule('open-help', { called }),
  });
  registerIntent({
    id: 'open-portfolio', maxWords: 7, group: 'Navegación', title: 'Abrir el portafolio', priority: 10,
    patterns: [/\b(portafolio|portfolio|proyectos?|certificados?|curriculum|cv|habilidades)\b/],
    examples: ['Ver portafolio', 'Muéstrame mis proyectos', 'Abre mi currículum'],
    run: ({ called }) => openModule('open-portfolio', { called }),
  });
  registerIntent({
    id: 'open-diagnostics', maxWords: 7, group: 'Navegación', title: 'Abrir el diagnóstico', priority: 10,
    patterns: [/\b(diagnostico|errores|modulos)\b/, /\bestado\b/, /\bsistema\b/, new RegExp('\\b' + OPEN + '\\b.*\\bsistema\\b')],
    examples: ['Estado del sistema', 'Abre el diagnóstico'],
    run: ({ called }) => openModule('open-diagnostics', { called }),
  });
  registerIntent({
    id: 'close-panel', maxWords: 4, group: 'Navegación', title: 'Cerrar el panel abierto', priority: 8,
    patterns: [/\b(cerrar|cierra|cierralo|volver|vuelve|inicio|atras|regresa|regresar)\b/],
    examples: ['Cerrar', 'Volver al inicio'],
    run: ({ called }) => { panels.close(); return say('Listo, volvemos al inicio.', { called }); },
  });

  // --- Sonido y voz de JONY ---
  registerIntent({
    id: 'voice-on', maxWords: 6, group: 'Sistema', title: 'Activar voz y sonidos', priority: 6,
    patterns: [/\b(activa|activar|enciende|encender|prende|prender|con) (el |la |los )?(sonido|sonidos|voz)\b/, /\bunmute\b/],
    examples: ['Activar voz', 'Activa el sonido'],
    run: ({ called }) => { sound.setMuted(false); sound.play('ping'); return say('Voz y sonidos activados.', { called }); },
  });
  registerIntent({
    id: 'voice-off', maxWords: 6, group: 'Sistema', title: 'Silenciar a JONY', priority: 5,
    patterns: [/\b(silencio|silenciar|silenciate|callate|mute|sin voz|sin sonido|sin sonidos)\b/],
    examples: ['Silencio', 'Cállate', 'Sin sonido'],
    run: () => { sound.setMuted(true); return say('Voz y sonidos silenciados.', { voice: false }); },
  });
  registerIntent({
    id: 'repeat', maxWords: 5, group: 'Sistema', title: 'Repetir lo último que dije', priority: 5,
    patterns: [/\b(repite|repitelo|repetir|dilo de nuevo|dilo otra vez|otra vez)\b/],
    examples: ['Repite eso', 'Dilo otra vez'],
    run: ({ called }) => {
      const last = lastJonyMessage();
      return say(last || 'Todavía no he dicho nada que repetir.', { called });
    },
  });

  // --- Informacion ---
  registerIntent({
    id: 'time', maxWords: 6, group: 'Información', title: 'Decir la hora', priority: 4,
    patterns: [/\bhora\b/],
    examples: ['Qué hora es'],
    run: ({ called }) => say('Son las ' + fmt({ hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()) + '.', { called }),
  });
  registerIntent({
    id: 'date', maxWords: 6, group: 'Información', title: 'Decir la fecha', priority: 4,
    patterns: [/\b(fecha|que dia|dia es|dia estamos)\b/],
    examples: ['Qué día es hoy', 'Qué fecha es'],
    run: ({ called }) => say('Hoy es ' + fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()) + '.', { called }),
  });

  // --- Conversacion basica ---
  registerIntent({
    id: 'who', maxWords: 5, group: 'Conversación', title: 'Presentarse', priority: 3,
    patterns: [/\bquien eres\b/, /\bcomo te llamas\b/, /\bque eres\b/],
    examples: ['Quién eres', 'Cómo te llamas'],
    run: ({ called }) => say('Soy ' + CONFIG.assistantName + ', tu asistente personal. Voy creciendo por fases y ya puedo escucharte.', { called }),
  });
  registerIntent({
    id: 'thanks', maxWords: 5, group: 'Conversación', title: 'Agradecer', priority: 3,
    patterns: [/\b(gracias|muchas gracias|te lo agradezco)\b/],
    examples: ['Gracias'],
    run: ({ called }) => say('A la orden, ' + CONFIG.userName + '.', { called }),
  });
  registerIntent({
    id: 'greet', maxWords: 4, group: 'Conversación', title: 'Saludar', priority: 1,
    patterns: [/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|jony|que tal)\b/],
    examples: ['Hola', 'Buenas tardes'],
    run: ({ called }) => say('Hola, ' + CONFIG.userName + '. ¿En qué te ayudo?', { called }),
  });

  // --- Proximas fases ---
  registerIntent({
    id: 'soon-study', maxWords: 6, group: 'Próximamente', title: 'Modo estudio (Fase 5)', priority: 2,
    patterns: [/\b(estudi\w*|quiz|flashcards?|resumen|resumir|estadistica|probabilidad)\b/],
    examples: ['Quiero estudiar', 'Hazme un quiz'],
    run: ({ called }) => sayComingSoon('El modo estudio', 5, { called }),
  });
  registerIntent({
    id: 'soon-docs', maxWords: 6, group: 'Próximamente', title: 'Código y documentos (Fase 6)', priority: 2,
    patterns: [/\b(codigo|programar|programa|diagrama|documento|informe)\b/],
    examples: ['Revisa mi código', 'Haz un diagrama'],
    run: ({ called }) => sayComingSoon('El trabajo con código y documentos', 6, { called }),
  });

  // --- Campo de texto ---
  const form = byId('cmd-form');
  const input = byId('cmd-input');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value;
    input.value = '';
    dispatch(value, { source: 'text' }).catch(() => say('Algo salió mal con ese comando.'));
  });
}
