// Respaldo y restauracion: ordenes de voz y acciones compartidas con la pestana.
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as api from '../core/api.js';
import { download } from '../core/download.js';
import { errorText } from '../study/ui.js';

const s = { list: null, busy: false, error: '', confirm: null, at: 0 };
const CONFIRM_MS = 60000;
export const get = () => s;
const changed = () => bus.emit('tools-changed');
const slow = { timeoutMs: 20000 };

export function when(iso) {
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
export function describe(c) {
  const n = (v, one, many) => (v ? v + ' ' + (v === 1 ? one : many) : null);
  return [n(c.tasks, 'tarea', 'tareas'), n(c.reminders, 'recordatorio', 'recordatorios'), n(c.habits, 'hábito', 'hábitos'), n(c.facts, 'recuerdo', 'recuerdos'), n(c.sessions, 'sesión de estudio', 'sesiones de estudio'), n(c.results, 'resultado', 'resultados')].filter(Boolean).join(', ') || 'sin datos';
}

export async function load() {
  s.list = (await api.get('/api/backup')).backups;
  return s.list;
}

// fn devuelve lo que JONY dira al terminar.
const work = async (called, fn) => {
  if (s.busy) return undefined;
  Object.assign(s, { busy: true, error: '' });
  changed();
  let message;
  try { message = await fn(); } catch (err) { s.error = errorText(err); message = s.error; }
  s.busy = false;
  changed();
  return message ? say(message, { called }) : undefined; // hablar tarda: los botones ya quedaron libres
};

export const create = (called = false) => work(called, async () => {
  const b = await api.send('POST', '/api/backup', {}, slow);
  await load();
  return 'Respaldo guardado: ' + describe(b.counts) + '.';
});

export const save = (name, called = false) => work(called, async () => {
  const data = await api.get('/api/backup/' + encodeURIComponent(name), slow);
  download(name, JSON.stringify(data, null, 2), 'application/json');
  return 'Descargué el respaldo. Guárdalo en un lugar seguro: contiene tus datos personales.';
});

// target: { name } de la lista, o { backup, label } de un archivo. Nada cambia hasta confirmar.
export function ask(target, called = false) {
  s.confirm = target;
  s.at = Date.now();
  changed();
  return say('Voy a reemplazar tus datos actuales por los del respaldo ' + target.label + '. Antes guardo una copia de lo que tienes ahora. ¿Confirmas? Di «sí, restaura» o «no».', { called });
}
export const pending = () => Boolean(s.confirm) && Date.now() - s.at < CONFIRM_MS;
export function cancel(called = false) { s.confirm = null; changed(); return say('De acuerdo, no cambié nada.', { called }); }

export const confirm = (called = false) => work(called, async () => {
  const target = s.confirm;
  s.confirm = null;
  if (!target) return undefined;
  const r = target.name ? await api.send('POST', '/api/backup/restore', { name: target.name }, slow) : await api.send('POST', '/api/backup/import', { backup: target.backup }, slow);
  await load().catch(() => {});
  bus.emit('data-restored');
  return 'Listo, recuperé ' + describe(r.counts) + '. Si te arrepientes, restaura la copia automática que acabo de guardar.';
});

export async function readBackupFile(file) {
  s.error = '';
  if (file.size > 5 * 1024 * 1024) s.error = 'Ese archivo es demasiado grande para ser un respaldo de JONY.';
  else {
    try {
      const backup = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (backup && backup.app === 'JONY' && Number.isFinite(Date.parse(backup.createdAt))) return ask({ backup, label: 'del ' + when(backup.createdAt) });
    } catch { /* se explica abajo */ }
    s.error = 'Ese archivo no es un respaldo de JONY o está dañado.';
  }
  changed();
  return say(s.error);
}

export function init() {
  registerIntent({
    id: 'backup-create', group: 'Herramientas', title: 'Hacer un respaldo de tus datos', priority: 50, maxWords: 9,
    patterns: [/^(?:haz|hazme|crea|creame|guarda|guardame|quiero|genera|hacer|crear)\b.*\b(?:respaldo|copia de seguridad|backup)\b/, /^(?:respalda|respaldar)\b/, /^(?:respaldo|copia de seguridad)$/],
    examples: ['Haz un respaldo', 'Respalda mis datos'],
    run: ({ called }) => create(called),
  });
  registerIntent({
    id: 'backup-restore', group: 'Herramientas', title: 'Restaurar un respaldo', priority: 51, maxWords: 9,
    patterns: [/^(?:restaura|restaurar|recupera|recuperar|carga|vuelve a)\b.*\b(?:respaldo|copia de seguridad|copia|backup|mis datos)\b/],
    examples: ['Restaura el último respaldo'],
    run: async ({ called }) => {
      try { await load(); } catch (err) { return say(errorText(err), { called }); }
      bus.emit('open-tools', { tab: 'backup', quiet: true });
      const last = s.list.find((b) => !b.auto) || s.list[0];
      if (!last) return say('Todavía no hay respaldos guardados. Di «haz un respaldo» para crear el primero.', { called });
      return ask({ name: last.name, label: 'del ' + when(last.createdAt) }, called);
    },
  });
  registerIntent({
    id: 'backup-yes', group: 'Herramientas', title: 'Confirmar la restauración', priority: 95, maxWords: 5, when: pending,
    patterns: [/^(?:si|confirmo|confirmar|dale|adelante|si restaura(?:lo)?|si confirmo|restaura(?:lo)?)$/],
    examples: ['Sí, restaura'],
    run: ({ called }) => confirm(called),
  });
  registerIntent({
    id: 'backup-no', group: 'Herramientas', title: 'Cancelar la restauración', priority: 95, maxWords: 5, when: pending,
    patterns: [/^(?:no|cancela|cancelar|mejor no|no restaures|dejalo)$/],
    examples: ['No, cancela'],
    run: ({ called }) => cancel(called),
  });
}
