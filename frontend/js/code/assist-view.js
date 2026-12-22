// Pestana "Programador": explicar, buscar errores y mejorar codigo. La revision basica funciona sin IA.
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { button, errorText, field, select } from '../study/ui.js';
import { assist } from '../docs/api.js';
import { jsonBytes } from '../docs/chunks.js';
import { LANGUAGES, checkCode } from './local-check.js';
import { parseReply, spokenReply } from './reply.js';

const TITLES = { explain: 'Explicación', errors: 'Errores encontrados', improve: 'Código mejorado' };
const s = { code: '', language: '', action: '', error: '', result: null, check: null, abort: null };
const changed = () => bus.emit('code-changed');

function describeCheck(r) {
  if (!r.supported) return r.language ? 'Para ' + r.language + ' no tengo revisión sin IA.' : 'No reconocí el lenguaje. Elígelo en la lista y vuelve a intentarlo.';
  if (!r.issues.length) return 'La revisión rápida no encontró descuidos. Eso no garantiza que funcione: pruébalo.';
  return 'La revisión rápida encontró ' + r.issues.length + (r.issues.length === 1 ? ' punto' : ' puntos') + ' por mirar.';
}

export async function run(action, called = false) {
  if (s.abort) return undefined;
  Object.assign(s, { error: '', result: null, check: null });
  if (!s.code.trim()) { changed(); return say('Pega primero el código en el recuadro y vuelve a pedírmelo.', { called }); }
  if (s.code.length > 12000 || jsonBytes(s.code) > 15500) { s.error = 'El código es muy largo. Pega solo la parte que quieres revisar.'; changed(); return say(s.error, { called }); }
  if (action === 'errors') s.check = checkCode(s.code, s.language);
  const abort = new AbortController();
  Object.assign(s, { abort, action });
  changed();
  if (called) say('Reviso el código, dame un momento.', { called });
  try {
    const r = await assist({ action, code: s.code, ...(s.language ? { language: s.language } : {}) }, abort.signal);
    if (s.abort !== abort) return undefined;
    Object.assign(s, { abort: null, result: { title: TITLES[action], ...r } });
    changed();
    return say(called ? spokenReply(r.text) || 'Listo, está en pantalla.' : 'Listo, ya lo tienes en pantalla.', { called });
  } catch (err) {
    if (s.abort !== abort) return undefined;
    Object.assign(s, { abort: null, error: errorText(err) });
    changed();
    return say(s.check ? describeCheck(s.check) + ' Con la IA no pude revisar: ' + s.error : s.error, { called });
  }
}

function cancel() {
  if (s.abort) s.abort.abort();
  s.abort = null;
  changed();
}

function codeBlock(part) {
  const copy = button('Copiar', async () => {
    try { await navigator.clipboard.writeText(part.text); copy.textContent = 'Copiado'; } catch { copy.textContent = 'No pude copiar: selecciónalo'; }
  }, { small: true });
  return el('div', { class: 'code-block' }, [
    el('div', { class: 'code-head' }, [el('span', { class: 'muted', text: part.lang || 'código' }), copy]),
    el('pre', { attrs: { tabindex: 0, 'aria-label': 'Código' } }, el('code', { text: part.text })),
  ]);
}

export function render() {
  const area = el('textarea', {
    class: 'code-area', attrs: { rows: 14, maxlength: 12000, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: 'Pega aquí tu código', 'aria-label': 'Código', 'data-key': 'code-text' },
    on: { input: () => { s.code = area.value; } },
  });
  area.value = s.code;
  const lock = s.abort ? { disabled: '' } : {};
  const { check, result } = s;
  return [
    field('Lenguaje', select(LANGUAGES, s.language, { 'data-key': 'code-lang' }, (v) => { s.language = v; })),
    area,
    el('div', { class: 'row-actions' }, [
      button('Explicar', () => run('explain'), { primary: true, attrs: { 'data-key': 'code-explain', ...lock } }),
      button('Buscar errores', () => run('errors'), { attrs: { 'data-key': 'code-errors', ...lock } }),
      button('Mejorar', () => run('improve'), { attrs: { 'data-key': 'code-improve', ...lock } }),
      s.abort ? button('Cancelar', cancel, { attrs: { 'data-key': 'code-cancel' } }) : null,
    ]),
    check ? el('article', { class: 'card' }, [
      el('h4', { text: 'Revisión rápida, sin IA' + (check.language ? ' (' + check.language + ')' : '') }),
      el('p', { class: 'muted', text: describeCheck(check) }),
      check.issues.length ? el('ul', { class: 'issues' }, check.issues.map((i) => el('li', { class: i.level, text: 'Línea ' + i.line + ': ' + i.text }))) : null,
    ]) : null,
    s.abort ? el('p', { class: 'loading', text: 'Revisando con la IA…', attrs: { role: 'status' } }) : null,
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    result ? el('article', { class: 'card summary' }, [
      el('h4', { text: result.title }),
      ...parseReply(result.text).map((p) => (p.type === 'code' ? codeBlock(p) : el('p', { class: p.type === 'bullet' ? 'bullet' : '', text: p.text }))),
      result.notice ? el('p', { class: 'muted', text: result.notice }) : null,
      el('div', { class: 'row-actions' }, [button('Leer en voz alta', () => say(spokenReply(result.text), { called: true }), { small: true })]),
    ]) : null,
    el('p', { class: 'muted', text: 'JONY no ejecuta tu código. Con la IA activa, lo que pegas se envía a Claude: quita antes contraseñas y claves.' }),
  ];
}
