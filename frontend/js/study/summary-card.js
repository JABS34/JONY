// Tarjeta con un resumen (parrafo y puntos), compartida por Estudio y Documentos.
import { el } from '../core/dom.js';
import { say } from '../core/assistant.js';
import { button } from './ui.js';

export const spokenSummary = (r) => r.summary.replace(/^- /gm, '').replace(/\n+/g, ' ');

export function summaryCard(r, actions = []) {
  return el('article', { class: 'card summary' }, [
    el('h4', { text: r.title }),
    ...r.summary.split('\n').filter((l) => l.trim()).map((l) => el('p', { class: l.startsWith('- ') ? 'bullet' : '', text: l.replace(/^- /, '') })),
    r.notice ? el('p', { class: 'muted', text: r.notice }) : null,
    el('div', { class: 'row-actions' }, [button('Leer en voz alta', () => say(spokenSummary(r), { called: true }), { small: true }), ...actions]),
  ]);
}
