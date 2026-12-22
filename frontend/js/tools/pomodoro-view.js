// Pestana "Pomodoro".
import { el } from '../core/dom.js';
import { button, field } from '../study/ui.js';
import * as pomodoro from './pomodoro.js';
import { LIMITS, PHASES, progress } from './pomodoro-logic.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 88;
const CIRCLE = 2 * Math.PI * R;

function ring() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('class', 'ring');
  svg.setAttribute('aria-hidden', 'true');
  const [track, fill] = ['track', 'fill'].map((name) => {
    const c = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ cx: 100, cy: 100, r: R, class: name })) c.setAttribute(k, v);
    svg.append(c);
    return c;
  });
  fill.setAttribute('stroke-dasharray', String(CIRCLE));
  return { svg, paint: (p) => fill.setAttribute('stroke-dashoffset', String(CIRCLE * (1 - Math.min(1, Math.max(0, p))))) };
}

export function render({ onTick }) {
  const s = pomodoro.get();
  const { svg, paint } = ring();
  const face = el('p', { class: 'timer-face' });
  const update = () => { face.textContent = pomodoro.clockText(); paint(progress(pomodoro.get(), Date.now())); };
  update();
  onTick(update);
  const setting = (key, label) => {
    const [min, max] = LIMITS[key];
    const input = el('input', {
      attrs: { type: 'number', min, max, step: 1, inputmode: 'numeric', 'data-key': 'pom-' + key },
      on: { change: () => { const n = Math.round(Number(input.value)); pomodoro.configure({ [key]: Math.min(max, Math.max(min, Number.isFinite(n) && input.value ? n : s.settings[key])) }); } },
    });
    input.value = s.settings[key];
    return field(label, input);
  };
  const key = (k) => ({ attrs: { 'data-key': k } });
  const controls = s.status === 'idle' ? [button('Empezar', () => pomodoro.start(), { primary: true, ...key('pom-start') })] : [
    s.status === 'running' ? button('Pausar', () => pomodoro.pause(), { primary: true, ...key('pom-toggle') }) : button('Reanudar', () => pomodoro.resume(), { primary: true, ...key('pom-toggle') }),
    button(s.phase === 'work' ? 'Saltar al descanso' : 'Saltar el descanso', () => pomodoro.skip(), key('pom-skip')),
    button('Terminar', () => pomodoro.stop(), key('pom-stop')),
  ];
  return [
    el('div', { class: 'pomodoro ' + s.phase + ' ' + s.status }, [
      svg,
      el('div', { class: 'pomodoro-face' }, [el('p', { class: 'muted', text: PHASES[s.phase] }), face, el('p', { class: 'muted', text: 'Bloque ' + s.round + ' de ' + s.settings.rounds })]),
    ]),
    el('div', { class: 'row-actions centered' }, controls),
    s.status === 'idle' ? el('div', { class: 'form-grid' }, [setting('work', 'Concentración (min)'), setting('short', 'Descanso corto (min)'), setting('long', 'Descanso largo (min)'), setting('rounds', 'Bloques por ronda')])
      : el('p', { class: 'muted', text: s.done === 1 ? 'Llevas 1 bloque completo.' : 'Llevas ' + s.done + ' bloques completos.' }),
    el('p', { class: 'muted', text: 'El aviso solo suena mientras la página de JONY está abierta.' }),
  ];
}
