// Panel "Codigo": Programador y Diagramas.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { createTabPanel } from '../core/tab-panel.js';

const views = { assist: () => import('./assist-view.js'), diagram: () => import('./diagram-view.js') };
const TABS = [
  { id: 'assist', label: 'Programador', file: 'frontend/js/code/assist-view.js', load: views.assist },
  { id: 'diagram', label: 'Diagramas', file: 'frontend/js/code/diagram-view.js', load: views.diagram },
];
const MY_CODE = '(?:mi|el|este|tu|del) ?(?:codigo|programa|script|funcion)';
const ACTIONS = [
  ['errors', new RegExp('^(?:busca|buscar|encuentra|revisa|dime|hay)\\b.*\\b(?:errores|fallos|bugs)\\b.*\\b(?:codigo|programa|script|funcion)\\b|^(?:revisa|depura|arregla|corrige) ' + MY_CODE + '\\b')],
  ['explain', new RegExp('^(?:explica|explicame|que hace) ' + MY_CODE + '\\b')],
  ['improve', new RegExp('^(?:mejora|mejorame|optimiza|limpia) ' + MY_CODE + '\\b')],
];

export function init() {
  const panel = createTabPanel({ name: 'code', tabs: TABS });
  const open = ({ tab, quiet = false, called = false } = {}) => {
    panel.open(tab);
    if (!quiet) say(panel.current().id === 'diagram' ? 'Diagramas. Escribe los pasos o descríbeme el proceso.' : 'Modo programador. Pega tu código y dime si lo explico, busco errores o lo mejoro.', { called });
  };
  bus.on('open-code', open);
  bus.on('code-changed', panel.schedule);
  byId('btn-code').addEventListener('click', () => open({ quiet: true }));

  registerIntent({
    id: 'code-open', group: 'Código', title: 'Modo programador', priority: 40, maxWords: 7,
    patterns: [/^(?:abre|abreme|muestra|muestrame|ver|activa|entra a|entra en|ve a|ir a)\b.*\b(?:codigo|programador|programacion|diagramas)\b/, /^(?:modo programador|codigo|programar|quiero programar|ayudame a programar|diagramas)$/],
    examples: ['Modo programador', 'Abre los diagramas'],
    run: ({ clean, called }) => open({ tab: /\bdiagramas\b/.test(clean) ? 'diagram' : 'assist', called }),
  });
  registerIntent({
    id: 'code-assist', group: 'Código', title: 'Explicar, revisar o mejorar tu código', priority: 43, maxWords: 10,
    patterns: ACTIONS.map(([, re]) => re),
    examples: ['Explica mi código', 'Busca errores en mi código', 'Mejora mi código'],
    run: async ({ clean, called }) => {
      open({ tab: 'assist', quiet: true });
      return (await views.assist()).run(ACTIONS.find(([, re]) => re.test(clean))[0], called);
    },
  });
  registerIntent({
    id: 'diagram-save', group: 'Código', title: 'Descargar el diagrama', priority: 47, maxWords: 8,
    patterns: [/^(?:descarga|descargar|guarda|guardar|exporta|exportar|baja)\b.*\bdiagrama\b/],
    examples: ['Descarga el diagrama'],
    run: async ({ clean, called }) => (await views.diagram()).save(/\bsvg\b/.test(clean) ? 'svg' : 'png', called),
  });
  registerIntent({
    id: 'diagram-make', group: 'Código', title: 'Hacer un diagrama de flujo', priority: 46, maxWords: 80,
    patterns: [/^(?:haz|hazme|hacer|crea|creame|crear|dibuja|dibujame|dibujar|genera|generame|generar|quiero|necesito)\b.{0,12}\b(?:diagrama|flujograma)\b/, /^diagrama de\b/],
    examples: ['Haz un diagrama de: pedir datos, validar, luego guardar', 'Dibuja un diagrama de flujo para sacar dinero de un cajero'],
    run: async ({ text, called }) => {
      const what = text.replace(/^.*?\b(?:diagrama|flujograma)\b(?:\s+de\s+(?:flujo|procesos?))?\s*(?:(?:del proceso de|del proceso|que muestre|sobre|para|con|de(?:l)?)\b)?\s*:?\s*/i, '').trim();
      open({ tab: 'diagram', quiet: true });
      if (what.length < 4) return say('Descríbeme el proceso, o escribe un paso por línea y pulsa «Dibujar».', { called });
      return (await views.diagram()).describe(what, called);
    },
  });
}
