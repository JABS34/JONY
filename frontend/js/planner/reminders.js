// Recordatorios: ordenes de voz/texto, reloj que los hace sonar y la alarma (con "posponer").
// Limite honesto: solo suenan mientras la pagina de JONY esta abierta.
import { byId } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import * as sound from '../core/sound.js';
import * as state from './state.js';
import { REMINDER_PREFIX, extractTitle, findBest, joinList, plural } from './nlu.js';
import { describeWhen, resolveInstant } from './dates.js';

const LATE_MS = 5 * 60000;     // si se paso por mas de esto mientras estaba cerrado, no suena: se avisa en el resumen
const REPEAT_MS = 30000;       // la alarma se repite cada 30 s...
const MAX_RINGS = 3;           // ...hasta 3 veces
const errorText = (err) => (err && err.message) || 'No pude completar eso.';

let active = null;             // { text } alarma que esta sonando
const queue = [];              // alarmas que sonaron mientras otra estaba activa
const firing = new Set();      // ids ya disparados en esta sesion
let ringTimer = 0;
let rings = 0;
let ticking = false;
let baseTitle = '';

const alarmActive = () => active !== null;

function ring() {
  sound.play('alarm');
  say('Recordatorio: ' + active.text, { called: true });
}

function showAlarm(reminder) {
  if (active) { queue.push(reminder.text); return; }
  active = { text: reminder.text };
  byId('alarm-text').textContent = 'Recordatorio: ' + reminder.text;
  byId('alarm').hidden = false;
  baseTitle = document.title;
  document.title = 'Recordatorio: ' + reminder.text;
  rings = 1;
  ring();
  clearInterval(ringTimer);
  ringTimer = setInterval(() => {
    if (!active || rings >= MAX_RINGS) { clearInterval(ringTimer); return; }
    rings += 1;
    ring();
  }, REPEAT_MS);
}

function dismiss() {
  clearInterval(ringTimer);
  byId('alarm').hidden = true;
  if (baseTitle) document.title = baseTitle;
  active = null;
  if (queue.length) showAlarm({ text: queue.shift() });
}

async function snooze(minutes) {
  if (!active) return false;
  const text = active.text;
  dismiss();
  try {
    await state.addReminder({ text, at: new Date(Date.now() + minutes * 60000).toISOString() });
    return true;
  } catch (err) {
    say(errorText(err), { called: true });
    return false;
  }
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const now = Date.now();
    for (const r of state.get().reminders) {
      if (r.fired || firing.has(r.id) || Date.parse(r.at) > now) continue;
      firing.add(r.id);
      try { await state.updateReminder(r.id, { fired: true }); } catch { /* sin servidor: igual suena una vez en esta sesion */ }
      showAlarm(r);
    }
  } finally {
    ticking = false;
  }
}

async function add({ text, called }) {
  const now = new Date();
  const { title, when } = extractTitle(text, REMINDER_PREFIX, now);
  if (!title) return say('¿Qué quieres que te recuerde? Por ejemplo: «recuérdame llamar a mamá mañana a las 5 de la tarde».', { called });
  if (!when.hasWhen) return say('¿Para cuándo? Vuelve a decírmelo con la hora, por ejemplo «mañana a las 5 de la tarde» o «en 10 minutos».', { called });
  const { at, past } = resolveInstant(when, now);
  if (!at || past) return say('Esa hora ya pasó. Dime una hora a futuro.', { called });
  try {
    await state.addReminder({ text: title, at: at.toISOString() });
  } catch (err) {
    return say(errorText(err), { called });
  }
  return say('Listo, te recordaré «' + title + '» ' + describeWhen(at, now) + '.', { called });
}

async function list({ called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const now = new Date();
  const upcoming = state.get().reminders
    .filter((r) => !r.fired && Date.parse(r.at) > now.getTime())
    .sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  if (!upcoming.length) return say('No tienes recordatorios pendientes.', { called });
  const shown = upcoming.slice(0, 4).map((r) => r.text + ' ' + describeWhen(new Date(r.at), now));
  const extra = upcoming.length - shown.length;
  return say('Tienes ' + plural(upcoming.length, 'recordatorio', 'recordatorios') + ': ' + joinList(extra > 0 ? [...shown, extra + ' más'] : shown) + '.', { called });
}

async function remove({ text, called }) {
  try { await state.load(); } catch (err) { return say(errorText(err), { called }); }
  const found = findBest(state.get().reminders, text.replace(/^\s*\S+\s+/, ''), (r) => r.text);
  if (!found) return say('No encontré ese recordatorio.', { called });
  if (found.ambiguous) return say('Encontré varios recordatorios parecidos: ' + joinList(found.ambiguous.map((r) => r.text)) + '. Sé más específico.', { called });
  try {
    await state.removeReminder(found.item.id);
  } catch (err) {
    return say(errorText(err), { called });
  }
  return say('Listo, cancelé el recordatorio «' + found.item.text + '».', { called });
}

const MINUTE_WORDS = { cinco: 5, diez: 10, quince: 15, veinte: 20, treinta: 30 };

export async function init() {
  registerIntent({
    id: 'reminder-add', group: 'Agenda', title: 'Crear un recordatorio', priority: 38, maxWords: 22,
    patterns: [/^(?:recuerdame|avisame)\b/, /^(?:ponme|crea|creame|agrega|agregame|anade|anademe|programa|programame)\b.*\brecordatorio\b/, /^nuevo recordatorio\b/],
    examples: ['Recuérdame llamar a mamá mañana a las 5 de la tarde', 'Avísame en 10 minutos que saque el pan'],
    run: add,
  });
  registerIntent({
    id: 'reminder-remove', group: 'Agenda', title: 'Cancelar un recordatorio', priority: 35, maxWords: 12,
    patterns: [/^(?:cancela|borra|elimina|quita)\b.*\brecordatorio\b/],
    examples: ['Cancela el recordatorio de llamar a mamá'],
    run: remove,
  });
  registerIntent({
    id: 'reminder-list', group: 'Agenda', title: 'Preguntar por mis recordatorios', priority: 33, maxWords: 8,
    patterns: [/\b(?:que recordatorios tengo|recordatorios pendientes|proximos recordatorios|tengo recordatorios)\b/],
    examples: ['Qué recordatorios tengo'],
    run: list,
  });
  registerIntent({
    id: 'alarm-snooze', group: 'Agenda', title: 'Posponer la alarma que suena', priority: 90, maxWords: 6, when: alarmActive,
    patterns: [/^(?:pospon|pospone|posponlo|posponer|snooze|mas tarde|despues|recuerdamelo)\b/],
    examples: ['Pospón 10 minutos', 'Más tarde'],
    run: async ({ clean, called }) => {
      const m = /\b(\d+|cinco|diez|quince|veinte|treinta) minutos?\b/.exec(clean);
      const minutes = m ? (/^\d+$/.test(m[1]) ? Number(m[1]) : MINUTE_WORDS[m[1]]) : 10;
      const n = Math.min(Math.max(minutes, 1), 240);
      if (await snooze(n)) say('De acuerdo, te lo recuerdo de nuevo en ' + plural(n, 'minuto', 'minutos') + '.', { called });
    },
  });
  registerIntent({
    id: 'alarm-dismiss', group: 'Agenda', title: 'Apagar la alarma que suena', priority: 90, maxWords: 4, when: alarmActive,
    patterns: [/^(?:listo|ya|ok|okay|vale|entendido|gracias|apagar|apaga|detener|detente|para|cancela|silencio|basta)(?: alarma| recordatorio)?$/],
    examples: ['Listo', 'Apaga la alarma'],
    run: ({ called }) => { dismiss(); return say('Entendido.', { called }); },
  });

  byId('alarm-dismiss').addEventListener('click', () => dismiss());
  byId('alarm-snooze').addEventListener('click', async () => { if (await snooze(10)) say('Te lo recuerdo de nuevo en 10 minutos.', { called: true }); });

  // Carga la agenda; si no hay servidor, simplemente no hay recordatorios en esta sesion.
  try { await state.load(); } catch { return; }
  const missed = state.get().reminders.filter((r) => !r.fired && Date.parse(r.at) < Date.now() - LATE_MS);
  state.setMissed(missed);
  for (const r of missed) {
    firing.add(r.id);
    state.updateReminder(r.id, { fired: true }).catch(() => {});
  }
  const start = () => { setInterval(tick, 1000); tick(); };
  if (window.__JONY_READY__) start(); else bus.on('app-ready', start);
}
