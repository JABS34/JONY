// Buscador: tareas, recordatorios, habitos, notas (memoria) y portafolio, por voz o desde el panel.
import { byId, el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import * as api from '../core/api.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as panels from '../core/panels.js';
import { extractSearchQuery, joinList, plural } from './nlu.js';

const GROUPS = [
  ['tarea', 'Tareas'], ['recordatorio', 'Recordatorios'], ['habito', 'Hábitos'], ['nota', 'Notas (memoria)'], ['portafolio', 'Portafolio'],
];
const OPEN_EVENT = { tarea: ['open-planner', { tab: 'tasks' }], recordatorio: ['open-planner', { tab: 'reminders' }], habito: ['open-planner', { tab: 'habits' }], nota: ['open-memory'], portafolio: ['open-portfolio'] };

let results = null; // { query, items } | { query, error }
let inputValue = '';

function render() {
  const body = byId('search-body');
  const input = el('input', { attrs: { type: 'text', id: 'search-input', maxlength: 100, placeholder: 'Busca en tus tareas, recordatorios, hábitos, notas y portafolio', 'data-key': 'search-input' } });
  input.value = inputValue;
  const form = el('form', {
    class: 'cmd', attrs: { autocomplete: 'off' },
    on: { submit: (event) => { event.preventDefault(); run(input.value, false); } },
  }, [
    el('label', { class: 'sr-only', text: 'Qué buscar', attrs: { for: 'search-input' } }),
    input,
    el('button', { class: 'btn btn-primary', text: 'Buscar', attrs: { type: 'submit' } }),
  ]);

  const nodes = [form];
  if (results && results.error) nodes.push(el('p', { class: 'error-text', attrs: { role: 'alert' }, text: results.error }));
  else if (results && !results.items.length) nodes.push(el('p', { class: 'muted', text: 'No encontré nada para «' + results.query + '».' }));
  else if (results) {
    nodes.push(el('p', { class: 'muted', text: plural(results.items.length, 'resultado', 'resultados') + ' para «' + results.query + '»:' }));
    for (const [type, label] of GROUPS) {
      const group = results.items.filter((x) => x.type === type);
      if (!group.length) continue;
      nodes.push(el('section', { class: 'pf-section' }, [
        el('h3', { text: label }),
        el('ul', { class: 'results' }, group.map((item) =>
          el('li', {}, [
            el('span', { class: 'result-text' }, [el('strong', { text: item.title }), item.detail ? el('span', { class: 'muted', text: item.detail }) : null]),
            el('button', {
              class: 'btn btn-small', text: 'Ver', attrs: { type: 'button', 'aria-label': 'Ver: ' + item.title },
              on: { click: () => { const [event, data] = OPEN_EVENT[item.type]; if (bus.has(event)) bus.emit(event, data); } },
            }),
          ])
        )),
      ]));
    }
  } else {
    nodes.push(el('p', { class: 'muted', text: 'También puedes decir: «busca redes en mis tareas».' }));
  }
  body.replaceChildren(...nodes);
  return input;
}

async function run(query, called) {
  const q = String(query || '').trim();
  inputValue = q;
  panels.open('panel-search');
  if (q.length < 2) {
    results = { query: q, error: 'Escribe al menos 2 letras para buscar.' };
    render();
    return say('¿Qué quieres que busque?', { called });
  }
  try {
    const json = await api.get('/api/search?q=' + encodeURIComponent(q));
    results = { query: q, items: Array.isArray(json && json.results) ? json.results : [] };
  } catch (err) {
    results = { query: q, error: (err && err.message) || 'No pude buscar.' };
    render();
    return say(results.error, { called });
  }
  render();
  if (!results.items.length) return say('No encontré nada sobre «' + q + '».', { called });
  const first = results.items.slice(0, 3).map((x) => x.title);
  return say('Encontré ' + plural(results.items.length, 'resultado', 'resultados') + ' para «' + q + '»: ' + joinList(first) + (results.items.length > 3 ? ' y más' : '') + '.', { called });
}

function openEmpty() {
  panels.open('panel-search');
  const input = render();
  input.focus({ preventScroll: true });
}

export function init() {
  bus.on('open-search', openEmpty);
  byId('btn-search').addEventListener('click', openEmpty);
  registerIntent({
    id: 'search', group: 'Agenda', title: 'Buscar en mis cosas', priority: 38, maxWords: 14,
    patterns: [
      /^(?:busca|buscame|buscar|encuentra|encuentrame)\b.*(?:\ben (?:mis|mi) (?:cosas|notas|tareas|habitos|agenda|datos|recuerdos|recordatorios|proyectos|portafolio|memoria)\b|\ben todo\b)/,
      /^busqueda\b/,
    ],
    examples: ['Busca redes en mis tareas', 'Busca en mis notas el examen'],
    run: ({ text, called }) => run(extractSearchQuery(text), called),
  });
}
