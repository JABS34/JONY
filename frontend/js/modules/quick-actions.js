// Botones rapidos: "¿que quieres hacer hoy?"
import { byId, el } from '../core/dom.js';
import { say, openModule } from '../core/assistant.js';
import * as sound from '../core/sound.js';

const ACTIONS = [
  { label: 'Ver mi portafolio', hint: 'Proyectos, habilidades y certificados', run: () => openModule('open-portfolio') },
  { label: 'Hablarle por voz', hint: 'Activa el micrófono y di «Oye JONY»', run: () => openModule('mic-toggle') },
  { label: 'Estado del sistema', hint: 'Módulos, servidor y errores', run: () => openModule('open-diagnostics') },
  { label: 'Organizar mi día', hint: 'Tareas, recordatorios, hábitos y calendario', run: () => openModule('open-planner') },
  { label: 'Buscar en mis cosas', hint: 'Tareas, notas, hábitos y portafolio', run: () => openModule('open-search') },
  { label: 'Estudiar', hint: 'Quizzes, tarjetas, resúmenes y estadística', run: () => openModule('open-study') },
  { label: 'Trabajar en documentos', hint: 'Resumir PDF y Word, dictar y tareas ULEAM', run: () => openModule('open-docs') },
  { label: 'Programar', hint: 'Explicar, corregir código y hacer diagramas', run: () => openModule('open-code') },
  { label: 'Usar las herramientas', hint: 'Pomodoro, calculadora, conversor y respaldo', run: () => openModule('open-tools') },
  { label: 'Conversar con JONY', hint: 'Preguntas libres con IA', run: () => openModule('start-chat') },
];

export function init() {
  const list = byId('quick-list');
  list.replaceChildren();
  for (const action of ACTIONS) {
    const tag = el('span', { class: 'action-tag ready', text: 'Listo' });
    const button = el(
      'button',
      {
        class: 'action',
        attrs: { type: 'button' },
        on: {
          click: () => {
            sound.play('ping');
            Promise.resolve(action.run()).catch(() => say('No pude completar esa acción.'));
          },
        },
      },
      [
        el('span', { class: 'action-main' }, [
          el('span', { class: 'action-label', text: action.label }),
          el('span', { class: 'action-hint', text: action.hint }),
        ]),
        tag,
      ]
    );
    list.append(el('li', {}, button));
  }
}
