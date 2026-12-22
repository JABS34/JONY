// Pestana "Tiempo": cronometro por materia, totales y resultados de tus practicas.
import { el } from '../core/dom.js';
import * as state from './state.js';
import * as timer from './timer.js';
import { performance, sumSeconds, totals } from './totals.js';
import { bar, button, clock, duration, errorText, field, select } from './ui.js';

const form = { subject: 'redes', scope: 'week', message: '' };
const SCOPES = [['today', 'Hoy'], ['week', 'Esta semana'], ['all', 'Total']];

export function render({ rerender, onTick }) {
  const { subjects, sessions, results, active, today } = state.get();
  const act = (fn) => async () => {
    form.message = '';
    try { await fn(); } catch (err) { form.message = errorText(err); rerender(); }
  };

  let top;
  if (active) {
    const face = el('p', { class: 'timer-face', text: clock(state.activeSeconds()), attrs: { role: 'timer', 'aria-live': 'off' } });
    onTick(() => { face.textContent = clock(state.activeSeconds()); });
    top = el('div', { class: 'timer card' + (active.paused ? ' paused' : '') }, [
      el('p', { class: 'muted', text: (active.paused ? 'En pausa: ' : 'Estudiando: ') + state.nameOf(active.subject) }),
      face,
      el('div', { class: 'row-actions' }, [
        button(active.paused ? 'Reanudar' : 'Pausar', act(() => state.timer(active.paused ? 'resume' : 'pause')), { attrs: { 'data-key': 'tm-pause' } }),
        button('Terminar y guardar', act(() => timer.finish()), { primary: true, attrs: { 'data-key': 'tm-stop' } }),
        button('Descartar', act(() => state.timer('cancel')), { attrs: { 'data-key': 'tm-cancel' } }),
      ]),
    ]);
  } else {
    if (!subjects.some((s) => s.id === form.subject)) form.subject = subjects[0].id;
    top = el('div', { class: 'form-grid' }, [
      field('Materia', select(subjects.map((s) => [s.id, s.name]), form.subject, { 'data-key': 'tm-subject' }, (v) => { form.subject = v; })),
      button('Empezar a estudiar', act(() => timer.begin(form.subject)), { primary: true, attrs: { 'data-key': 'tm-start' } }),
    ]);
  }

  const rows = totals(sessions, today, form.scope);
  const max = rows.length ? rows[0].seconds : 1;
  const perf = performance(results);
  return [
    top,
    form.message ? el('p', { class: 'error-text', text: form.message, attrs: { role: 'alert' } }) : null,
    el('section', { class: 'pf-section' }, [
      el('div', { class: 'practice-head' }, [
        el('h3', { text: 'Tiempo por materia' }),
        select(SCOPES, form.scope, { 'aria-label': 'Período', 'data-key': 'tm-scope' }, (v) => { form.scope = v; rerender(); }),
      ]),
      ...(rows.length
        ? [el('p', { class: 'muted', text: 'Total: ' + duration(sumSeconds(rows)) }), ...rows.map((r) => el('div', { class: 'stat-row' }, [el('span', { text: state.nameOf(r.subject) }), bar(r.seconds / max, state.nameOf(r.subject) + ': ' + duration(r.seconds)), el('span', { class: 'num', text: duration(r.seconds) })]))]
        : [el('p', { class: 'muted', text: 'Nada registrado en este período. Di «voy a estudiar redes» y empiezo a contar.' })]),
    ]),
    el('section', { class: 'pf-section' }, [
      el('h3', { text: 'Tus aciertos' }),
      ...(perf.length
        ? [el('p', { class: 'muted', text: 'Últimos 10 intentos de cada materia, de la que más necesita repaso a la que mejor llevas.' }), ...perf.map((r) => el('div', { class: 'stat-row' }, [el('span', { text: state.nameOf(r.subject) }), bar(r.ratio, state.nameOf(r.subject) + ': ' + Math.round(r.ratio * 100) + ' % de aciertos'), el('span', { class: 'num', text: Math.round(r.ratio * 100) + ' %' })]))]
        : [el('p', { class: 'muted', text: 'Haz un quiz o un repaso con tarjetas y aquí verás cómo vas.' })]),
    ]),
  ];
}
