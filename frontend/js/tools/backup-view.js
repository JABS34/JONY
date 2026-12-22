// Pestana "Respaldo".
import { el } from '../core/dom.js';
import { button } from '../study/ui.js';
import * as backup from './backup.js';

export function render({ rerender }) {
  const s = backup.get();
  if (!s.list) { backup.load().then(rerender, (err) => { s.list = []; s.error = err.message; rerender(); }); }
  const picker = el('input', { class: 'sr-only', attrs: { type: 'file', id: 'backup-file', 'aria-label': 'Archivo de respaldo', accept: '.json', tabindex: -1 }, on: { change: () => { if (picker.files[0]) backup.readBackupFile(picker.files[0]); } } });
  const lock = s.busy ? { disabled: '' } : {};
  return [
    el('p', { text: 'Un respaldo guarda tu agenda, tus recuerdos y tu historial de estudio. No incluye la clave de la IA ni los borradores de documentos.' }),
    el('div', { class: 'row-actions' }, [
      button('Hacer un respaldo ahora', () => backup.create(), { primary: true, attrs: { 'data-key': 'bk-create', ...lock } }),
      button('Restaurar desde un archivo', () => picker.click(), { attrs: { 'data-key': 'bk-file', ...lock } }),
      picker,
    ]),
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    s.confirm ? el('article', { class: 'card confirm', attrs: { role: 'alertdialog', 'aria-label': 'Confirmar restauración' } }, [
      el('p', { text: 'Se reemplazarán tus datos actuales por los del respaldo ' + s.confirm.label + '. Antes se guarda una copia automática.' }),
      el('div', { class: 'row-actions' }, [button('Sí, restaurar', () => backup.confirm(), { primary: true, attrs: { 'data-key': 'bk-yes', ...lock } }), button('No', () => backup.cancel(), { attrs: { 'data-key': 'bk-no' } })]),
    ]) : null,
    el('h3', { text: 'Respaldos en esta computadora' }),
    !s.list ? el('p', { class: 'loading', text: 'Cargando…' }) : s.list.length ? el('div', { class: 'backup-list' }, s.list.map((b) => el('article', { class: 'card' }, [
      el('h4', { text: backup.when(b.createdAt) + (b.auto ? ' (copia automática)' : '') }),
      el('p', { class: 'muted', text: backup.describe(b.counts) }),
      el('div', { class: 'row-actions' }, [
        button('Restaurar', () => backup.ask({ name: b.name, label: 'del ' + backup.when(b.createdAt) }), { small: true, attrs: { 'data-key': 'bk-r-' + b.name, ...lock } }),
        button('Descargar', () => backup.save(b.name), { small: true, attrs: { 'data-key': 'bk-d-' + b.name, ...lock } }),
      ]),
    ]))) : el('p', { class: 'muted', text: 'Todavía no hay ninguno.' }),
    el('p', { class: 'muted', text: 'Se guardan los últimos 20 en backend/data/respaldos. Descarga uno de vez en cuando a otro disco o a la nube, por si se daña la computadora.' }),
  ];
}
