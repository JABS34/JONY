// Panel con todas las ordenes que JONY entiende (se arma solo desde el registro de intenciones).
import { byId, el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { listIntents } from '../core/intents.js';
import * as panels from '../core/panels.js';

function render() {
  const body = byId('help-body');
  const groups = new Map();
  for (const intent of listIntents()) {
    if (!groups.has(intent.group)) groups.set(intent.group, []);
    groups.get(intent.group).push(intent);
  }

  const blocks = [
    el('section', { class: 'pf-section' }, [
      el('h3', { text: 'Cómo hablarle' }),
      el('p', { text: 'Activa el micrófono y di «Oye JONY» seguido de tu orden, por ejemplo: «Oye JONY, ver portafolio». También puedes escribir las mismas órdenes en el campo de texto.' }),
    ]),
  ];

  for (const [name, items] of groups) {
    blocks.push(el('section', { class: 'pf-section' }, [
      el('h3', { text: name }),
      ...items.map((intent) =>
        el('article', { class: 'card' }, [
          el('h4', { text: intent.title }),
          el('p', {}, intent.examples.slice(0, 3).map((e) => el('span', { class: 'example', text: '«' + e + '»' }))),
        ])
      ),
    ]));
  }

  blocks.push(el('section', { class: 'pf-section' }, [
    el('h3', { text: 'Privacidad de la voz' }),
    el('p', { class: 'muted', text: 'Mientras el micrófono está activo, tu navegador (Chrome o Edge) envía el audio a su servicio de reconocimiento de voz para convertirlo en texto. JONY no guarda tu audio y solo actúa cuando oye «Oye JONY». Apaga el micrófono cuando no lo uses.' }),
  ]));

  body.replaceChildren(...blocks);
}

function open(data) {
  panels.open('panel-help');
  render();
  say('Estos son los comandos que entiendo. Llámame diciendo «Oye JONY».', { called: Boolean(data && data.called) });
}

export function init() {
  bus.on('open-help', open);
}
