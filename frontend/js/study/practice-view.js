// Pestana "Practicar": elegir materia y modo, responder el quiz, voltear tarjetas y resumir.
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import * as state from './state.js';
import * as practice from './practice.js';
import * as summary from './summary.js';
import { LETTER, finalSpeech } from './session.js';
import { bar, button, errorText, field, select } from './ui.js';

const KINDS = [['quiz', 'Quiz'], ['cards', 'Tarjetas'], ['summary', 'Resumen']];
const form = { kind: 'quiz', subject: 'redes', count: '5', topic: '', newSubject: '', message: '' };

export function setKind(kind) { if (KINDS.some(([k]) => k === kind)) form.kind = kind; }

function input(key, attrs) {
  const node = el('input', { attrs: { type: 'text', 'data-key': 'study-' + key, ...attrs }, on: { input: () => { form[key] = node.value; } } });
  node.value = form[key];
  return node;
}

function modeSwitch(rerender) {
  return el('div', { class: 'segmented', attrs: { role: 'group', 'aria-label': 'Qué quieres hacer' } }, KINDS.map(([id, label]) =>
    button(label, () => { form.kind = id; rerender(); }, { cls: form.kind === id ? 'on' : '', attrs: { 'aria-pressed': String(form.kind === id), 'data-key': 'study-kind-' + id } })));
}

function setupView(rerender) {
  const { subjects } = state.get();
  if (!subjects.some((s) => s.id === form.subject)) form.subject = subjects[0].id;
  const current = subjects.find((s) => s.id === form.subject);
  const msg = el('p', { class: 'error-text', text: form.message, attrs: { role: 'alert' } });
  const fail = (err) => { form.message = errorText(err); rerender(); };
  const begin = () => practice.start({ subject: form.subject, kind: form.kind, count: Number(form.count), topic: form.topic.trim() });

  const nodes = [
    el('form', { class: 'form-grid', attrs: { autocomplete: 'off' }, on: { submit: (e) => { e.preventDefault(); begin(); } } }, [
      field('Materia', select(subjects.map((s) => [s.id, s.name]), form.subject, { 'data-key': 'study-subject' }, (v) => { form.subject = v; form.message = ''; rerender(); })),
      field('Cantidad', select(['3', '5', '10', '15'].map((n) => [n, n + (form.kind === 'quiz' ? ' preguntas' : ' tarjetas')]), form.count, { 'data-key': 'study-count' }, (v) => { form.count = v; })),
      field('Tema (opcional)', input('topic', { maxlength: 80, placeholder: 'Por ejemplo: subredes' })),
      el('button', { class: 'btn btn-primary', text: form.kind === 'quiz' ? 'Empezar quiz' : 'Empezar tarjetas', attrs: { type: 'submit', 'data-key': 'study-start' } }),
    ]),
    msg,
    el('p', { class: 'muted', text: 'Manos libres: di «Oye JONY, quiz de redes» y responde solo con la letra.' }),
    el('details', { class: 'more' }, [
      el('summary', { text: 'Materias libres' }),
      el('form', {
        class: 'cmd', attrs: { autocomplete: 'off' },
        on: {
          submit: async (e) => {
            e.preventDefault();
            const name = form.newSubject.trim();
            if (!name) return;
            try {
              const { subject, duplicate } = await state.addSubject(name);
              form.subject = subject.id; form.newSubject = ''; form.message = duplicate ? 'Esa materia ya existe.' : '';
              rerender();
            } catch (err) { fail(err); }
          },
        },
      }, [
        input('newSubject', { maxlength: 60, placeholder: 'Nueva materia, por ejemplo: Cálculo', 'aria-label': 'Nueva materia' }),
        el('button', { class: 'btn', text: 'Agregar', attrs: { type: 'submit' } }),
      ]),
      el('p', { class: 'muted', text: 'Las materias libres no tienen banco propio: sus preguntas se crean con la IA.' }),
      current.custom ? button('Borrar «' + current.name + '» y su historial', async () => {
        try { await state.removeSubject(current.id); } catch (err) { fail(err); }
      }, { small: true, attrs: { 'data-key': 'study-del' } }) : null,
    ]),
  ];
  return nodes;
}

function optionList(item, answered, onPick) {
  return el('ol', { class: 'options' }, item.options.map((text, i) => {
    const mark = !answered ? '' : i === item.answer ? ' right' : i === answered.choice ? ' wrong' : '';
    return el('li', {}, el('button', {
      class: 'option' + mark,
      attrs: { type: 'button', 'data-key': 'opt-' + i, ...(answered ? { disabled: '' } : {}) },
      on: { click: () => onPick(i) },
    }, [el('span', { class: 'letter', text: LETTER[i] }), el('span', { text }), mark ? el('span', { class: 'sr-only', text: mark === ' right' ? ' (correcta)' : ' (tu respuesta, incorrecta)' }) : null]));
  }));
}

function feedback(last) {
  const { item, answered } = last;
  return el('div', { class: 'feedback ' + (answered.ok ? 'ok' : 'bad') }, [
    el('strong', { text: answered.ok ? 'Correcto' : 'Era la ' + LETTER[item.answer] + ': ' + item.options[item.answer] }),
    el('p', { text: item.why }),
  ]);
}

function sessionView({ session, last, handsFree }) {
  const quiz = session.kind === 'quiz';
  const head = el('div', { class: 'practice-head' }, [
    el('span', { text: state.nameOf(session.subject) + (session.topic ? ' · ' + session.topic : '') }),
    el('span', { class: 'badge ' + (session.source === 'ai' ? 'ok' : 'warn'), text: session.source === 'ai' ? 'Creado con IA' : 'Banco local' }),
  ]);
  const notice = session.notice ? el('p', { class: 'muted', text: session.notice }) : null;

  if (session.finished) {
    return [
      head,
      last && quiz ? feedback(last) : null,
      el('h3', { text: finalSpeech(session) }),
      session.missed.length ? el('section', { class: 'pf-section' }, [
        el('h4', { text: 'Para repasar' }),
        ...session.missed.map((m) => el('article', { class: 'card' }, [
          el('strong', { text: m.question || m.front }),
          el('p', { text: quiz ? m.options[m.answer] + '. ' + m.why : m.back }),
        ])),
      ]) : null,
      el('div', { class: 'row-actions' }, [
        session.missed.length ? button('Repetir las falladas', practice.retryMissed, { primary: true, attrs: { 'data-key': 'pr-retry' } }) : null,
        button('Nueva práctica', () => practice.stop({ silent: true }), { attrs: { 'data-key': 'pr-new' } }),
      ]),
    ];
  }

  const { item, answered } = session;
  const progress = bar(session.index / session.total, 'Avance: ' + session.index + ' de ' + session.total);
  const counter = el('p', { class: 'muted', text: (quiz ? 'Pregunta ' : 'Tarjeta ') + (session.index + 1) + ' de ' + session.total + ' · ' + session.correct + (quiz ? (session.correct === 1 ? ' correcta' : ' correctas') : (session.correct === 1 ? ' sabida' : ' sabidas')) });
  const stop = button('Terminar', () => practice.stop(), { attrs: { 'data-key': 'pr-stop' } });

  if (quiz) {
    return [
      head, notice, progress, counter,
      handsFree && last ? feedback(last) : null,
      el('h3', { class: 'question', text: item.question }),
      optionList(item, answered, (i) => practice.answer(i)),
      answered ? feedback({ item, answered }) : null,
      el('div', { class: 'row-actions' }, [
        answered
          ? button(session.index + 1 === session.total ? 'Ver resultado' : 'Siguiente', practice.next, { primary: true, attrs: { 'data-key': 'pr-next' } })
          : button('No sé', () => practice.answer(-1), { attrs: { 'data-key': 'pr-skip' } }),
        stop,
      ]),
    ];
  }
  return [
    head, notice, progress, counter,
    el('div', { class: 'flashcard' + (session.revealed ? ' flipped' : '') }, [
      el('p', { class: 'question', text: item.front }),
      session.revealed ? el('p', { class: 'back', text: item.back }) : null,
    ]),
    el('div', { class: 'row-actions' }, [
      ...(session.revealed
        ? [button('La sabía', () => practice.grade(true), { primary: true, attrs: { 'data-key': 'pr-known' } }), button('No la sabía', () => practice.grade(false), { attrs: { 'data-key': 'pr-unknown' } })]
        : [button('Ver respuesta', practice.reveal, { primary: true, attrs: { 'data-key': 'pr-reveal' } })]),
      stop,
    ]),
  ];
}

export function render({ rerender }) {
  const p = practice.get();
  if (p.loading) return [el('p', { class: 'loading', text: 'Preparando tu práctica…', attrs: { role: 'status' } }), button('Cancelar', () => practice.stop({ silent: true }), { small: true })];
  if (p.session) {
    bus.emit('study-practice-visible');
    return sessionView(p);
  }
  return [
    modeSwitch(rerender),
    p.error ? el('p', { class: 'error-text', text: p.error, attrs: { role: 'alert' } }) : null,
    ...(form.kind === 'summary' ? summary.view(rerender) : setupView(rerender)),
  ];
}
