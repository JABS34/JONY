// Modo presentacion: diapositivas a pantalla completa con voz, teclado, clic y gestos.
import { byId, el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { normalize } from '../core/text.js';
import * as api from '../core/api.js';
import * as panels from '../core/panels.js';
import * as sound from '../core/sound.js';
import * as capture from '../core/voice-capture.js';
import { wordsToNumbers } from '../tools/calc/words.js';
import { clock } from '../study/ui.js';
import * as draft from '../docs/draft.js';
import { parseBlocks } from '../docs/model.js';
import { fromBlocks, fromPortfolio } from './slides.js';

let slides = [];
let at = 0;
let on = false;
let since = 0;
let back = null;
export const isOn = () => on;
export const position = () => ({ at, total: slides.length });

function paint(direction = 1) {
  const slide = slides[at];
  const node = el('article', { class: 'slide ' + slide.kind + (direction < 0 ? ' back' : '') }, [
    el('h2', { text: slide.title }),
    slide.subtitle ? el('p', { class: 'slide-subtitle', text: slide.subtitle }) : null,
    ...slide.items.map((i) => el('p', { class: 'slide-' + i.type, text: i.text })),
  ]);
  byId('present-slide').replaceChildren(node);
  byId('present-count').textContent = (at + 1) + ' de ' + slides.length;
  byId('present-prev').disabled = at === 0;
  byId('present-next').disabled = at === slides.length - 1;
  byId('present-bar').style.width = Math.round(((at + 1) / slides.length) * 100) + '%';
}

export function go(index) {
  const next = Math.min(slides.length - 1, Math.max(0, index));
  if (!on || next === at) return;
  const direction = next > at ? 1 : -1;
  at = next;
  paint(direction);
}
export const next = () => go(at + 1);
export const previous = () => go(at - 1);

export function stop({ silent = false } = {}) {
  if (!on) return undefined;
  on = false;
  capture.stop('present');
  byId('present').hidden = true;
  byId('stage').inert = false;
  document.body.classList.remove('presenting');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (back && document.contains(back)) back.focus({ preventScroll: true });
  const minutes = clock(Math.round((Date.now() - since) / 1000));
  return silent ? undefined : say('Presentación terminada. Duró ' + minutes + '.', { called: true });
}

// Mientras presentas, lo que hablas con el publico se ignora: solo valen estas ordenes cortas.
function onText(text) {
  const clean = normalize(text);
  const jump = /^(?:diapositiva|ve a la(?: diapositiva)?|pagina) (?:numero )?(\d+)$/.exec(wordsToNumbers(clean));
  if (jump) go(Number(jump[1]) - 1);
  else if (/^(?:siguiente|siguiente diapositiva|avanza|adelante|la que sigue)$/.test(clean)) next();
  else if (/^(?:anterior|diapositiva anterior|atras|regresa|retrocede)$/.test(clean)) previous();
  else if (/^(?:primera diapositiva|al inicio)$/.test(clean)) go(0);
  else if (/^(?:ultima diapositiva|al final)$/.test(clean)) go(slides.length - 1);
  else if (/^(?:termina|terminar|cierra|sal de|fin de|acaba)(?: la)? presentacion$/.test(clean)) stop();
  return true;
}

export function start(list, called = false) {
  if (!list.length) return say('No hay nada que presentar todavía. Escribe un documento con títulos y vuelve a pedírmelo.', { called });
  slides = list;
  at = 0;
  back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  panels.close();
  on = true;
  since = Date.now();
  byId('present').hidden = false;
  byId('stage').inert = true;
  document.body.classList.add('presenting');
  paint();
  byId('present-next').focus({ preventScroll: true });
  const root = document.documentElement;
  if (root.requestFullscreen) root.requestFullscreen().catch(() => {}); // por voz el navegador puede negarlo: se ve igual
  capture.start({ id: 'present', status: 'Presentando. Di «siguiente», «anterior» o «termina la presentación»', onText });
  if (called) bus.emit('mic-request');
  sound.play('open');
  return say('Presentación lista: ' + slides.length + (slides.length === 1 ? ' diapositiva.' : ' diapositivas.'), { called });
}

export function presentDraft(called = false) {
  const { title, text, format, cover } = draft.get();
  return start(fromBlocks(parseBlocks(text), { title: title.trim(), subtitle: format === 'uleam' ? [cover.subject, cover.author].filter(Boolean).join(' · ') : '' }), called);
}

async function presentPortfolio(called) {
  let data;
  try { data = await api.get('/api/portfolio'); } catch (err) { return say(err.message, { called }); }
  return start(fromPortfolio(data), called);
}

export function init() {
  registerIntent({
    id: 'present-portfolio', group: 'Presentación', title: 'Presentar tu portafolio', priority: 57, maxWords: 8,
    patterns: [/^(?:presenta|presentar|expon|exponer|muestra)\b.*\b(?:portafolio|curriculum)\b.*\b(?:presentacion|diapositivas)\b/, /^(?:presenta|presentar|expon) (?:mi )?(?:portafolio|curriculum)$/],
    examples: ['Presenta mi portafolio'],
    run: ({ called }) => presentPortfolio(called),
  });
  registerIntent({
    id: 'present-stop', group: 'Presentación', title: 'Terminar la presentación', priority: 58, maxWords: 5, when: () => on,
    patterns: [/^(?:termina|terminar|cierra|sal de|sal|cerrar|fin)\b/], examples: ['Termina la presentación'], run: () => stop(),
  });
  registerIntent({
    id: 'present-move', group: 'Presentación', title: 'Pasar diapositivas', priority: 58, maxWords: 5, when: () => on,
    patterns: [/^(?:siguiente|anterior|avanza|adelante|atras|retrocede|regresa|diapositiva|primera|ultima)\b/], examples: ['Siguiente', 'Anterior', 'Diapositiva 3'], run: ({ clean }) => onText(clean),
  });
  registerIntent({
    id: 'present-doc', group: 'Presentación', title: 'Presentar tu documento', priority: 56, maxWords: 8,
    patterns: [/^(?:modo presentacion|presentacion|(?:inicia|empieza|comienza|activa)\b.*\bpresentacion)$/, /^(?:presenta|presentar|expon|exponer) (?:el|mi|este) (?:documento|trabajo|tarea|informe|borrador)$/],
    examples: ['Modo presentación', 'Presenta mi documento'],
    run: ({ called }) => presentDraft(called),
  });

  byId('present-next').addEventListener('click', next);
  byId('present-prev').addEventListener('click', previous);
  byId('present-exit').addEventListener('click', () => stop());
  document.addEventListener('keydown', (e) => {
    if (!on || e.altKey || e.ctrlKey || e.metaKey) return;
    const button = e.target instanceof HTMLButtonElement;
    if (e.key === 'Escape') stop();
    else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !button)) next();
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) previous();
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(slides.length - 1);
    else return;
    e.preventDefault();
  });
  // En pantalla completa, Escape lo atiende el navegador: al salir se cierra tambien la presentacion.
  document.addEventListener('fullscreenchange', () => { if (on && !document.fullscreenElement) stop(); });
  setInterval(() => { if (on) byId('present-time').textContent = clock(Math.round((Date.now() - since) / 1000)); }, 1000);
  bus.on('capture-changed', () => { if (on && !capture.active()) capture.start({ id: 'present', status: 'Presentando', onText }); });
}
