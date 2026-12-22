'use strict';
// Almacen de la agenda: validacion, limites, escritura segura y recuperacion de archivos danados.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PlannerStore, PlannerError } = require('../../backend/planner/store');
const { makeReporter } = require('../helpers/harness');

const r = makeReporter('unit/planner-store');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jony-planner-'));
let n = 0;
const fresh = () => new PlannerStore(path.join(dir, 'p' + (++n) + '.json'));

async function code(promise) {
  try { await promise; return 'ok'; } catch (e) { return e instanceof PlannerError ? e.code : 'otro:' + e.message; }
}

(async () => {
  // ---- Tareas ----
  let s = fresh();
  const t = await s.addTask({ title: '  Entregar   informe de redes  ', due: '2026-10-12', time: '17:30' });
  r.ok('tarea: limpia espacios y guarda fecha y hora', t.title === 'Entregar informe de redes' && t.due === '2026-10-12' && t.time === '17:30' && t.done === false);
  r.ok('tarea: sin fecha la hora se descarta', (await s.addTask({ title: 'Sin fecha', time: '10:00' })).time === null);
  r.ok('tarea vacia = empty', (await code(s.addTask({ title: '   ' }))) === 'empty');
  r.ok('tarea con fecha inexistente = date', (await code(s.addTask({ title: 'x', due: '2026-02-31' }))) === 'date');
  r.ok('tarea con fecha mal escrita = date', (await code(s.addTask({ title: 'x', due: '12/10/2026' }))) === 'date');
  r.ok('tarea con hora invalida = time', (await code(s.addTask({ title: 'x', due: '2026-10-12', time: '25:00' }))) === 'time');
  r.ok('titulo con caracteres de control se limpia', (await s.addTask({ title: 'a\u0000b\u0007c' })).title === 'abc');
  r.ok('titulo largo se recorta a 200', (await s.addTask({ title: 'x'.repeat(500) })).title.length === 200);

  const done = await s.updateTask(t.id, { done: true });
  r.ok('completar tarea guarda doneAt', done.done === true && typeof done.doneAt === 'string');
  r.ok('reabrir tarea quita doneAt', (await s.updateTask(t.id, { done: false })).doneAt === null);
  r.ok('quitar fecha quita tambien la hora', (await s.updateTask(t.id, { due: null })).time === null);
  r.ok('done no booleano = invalid', (await code(s.updateTask(t.id, { done: 'si' }))) === 'invalid');
  r.ok('actualizar tarea inexistente = notfound', (await code(s.updateTask('00000000-0000-0000-0000-000000000000', { done: true }))) === 'notfound');
  r.ok('borrar tarea', (await s.removeTask(t.id)) === true && (await s.removeTask(t.id)) === false);

  // ---- Recordatorios ----
  s = fresh();
  const future = new Date(Date.now() + 3600000).toISOString();
  const rem = await s.addReminder({ text: 'Llamar a mamá', at: future });
  r.ok('recordatorio: guarda ISO normalizado', rem.at === future && rem.fired === false);
  r.ok('recordatorio con fecha basura = instant', (await code(s.addReminder({ text: 'x', at: 'mañana' }))) === 'instant');
  r.ok('recordatorio a 10 anos = instant', (await code(s.addReminder({ text: 'x', at: new Date(Date.now() + 10 * 365 * 86400000).toISOString() }))) === 'instant');
  r.ok('recordatorio sin texto = empty', (await code(s.addReminder({ text: '', at: future }))) === 'empty');
  const fired = await s.updateReminder(rem.id, { fired: true });
  r.ok('marcar recordatorio como sonado', fired.fired === true);
  const later = new Date(Date.now() + 7200000).toISOString();
  r.ok('reprogramar un recordatorio lo vuelve a armar', (await s.updateReminder(rem.id, { at: later })).fired === false);
  r.ok('borrar recordatorio', (await s.removeReminder(rem.id)) === true);

  // ---- Habitos ----
  s = fresh();
  const { habit, duplicate } = await s.addHabit({ name: 'Hacer ejercicio', goal: 5 });
  r.ok('habito: se crea con meta', duplicate === false && habit.goal === 5 && habit.log.length === 0);
  const again = await s.addHabit({ name: 'hacer EJERCICIO' });
  r.ok('habito duplicado (sin importar mayusculas) no se repite', again.duplicate === true && again.habit.id === habit.id);
  r.ok('meta fuera de rango = invalid', (await code(s.addHabit({ name: 'x', goal: 9 }))) === 'invalid');
  r.ok('marcar un dia', (await s.setHabitDay(habit.id, '2026-10-10', true)).log.join() === '2026-10-10');
  await s.setHabitDay(habit.id, '2026-10-09', true);
  r.ok('el registro queda ordenado y sin repetidos', (await s.setHabitDay(habit.id, '2026-10-10', true)).log.join() === '2026-10-09,2026-10-10');
  r.ok('desmarcar un dia', (await s.setHabitDay(habit.id, '2026-10-09', false)).log.join() === '2026-10-10');
  r.ok('fecha invalida en habito = date', (await code(s.setHabitDay(habit.id, '2026-13-01', true))) === 'date');

  // ---- Limites ----
  s = fresh();
  for (let i = 0; i < 30; i++) await s.addHabit({ name: 'habito ' + i });
  r.ok('maximo de 30 habitos', (await code(s.addHabit({ name: 'uno mas' }))) === 'full');

  // ---- Concurrencia y escritura segura ----
  s = fresh();
  await Promise.all(Array.from({ length: 40 }, (_, i) => s.addTask({ title: 'tarea ' + i })));
  const all = await s.read();
  r.ok('40 escrituras simultaneas: no se pierde ninguna', all.tasks.length === 40 && new Set(all.tasks.map((x) => x.id)).size === 40, all.tasks.length);
  r.ok('no quedan archivos temporales', fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')).length === 0);

  // ---- Archivo danado o con datos raros ----
  const bad = path.join(dir, 'roto.json');
  fs.writeFileSync(bad, '{ esto no es json');
  const sb = new PlannerStore(bad);
  r.ok('archivo danado: arranca limpio', (await sb.read()).tasks.length === 0);
  r.ok('archivo danado: se conserva una copia', fs.readdirSync(dir).some((f) => f.startsWith('roto.danado-')));
  const weird = path.join(dir, 'raro.json');
  fs.writeFileSync(weird, JSON.stringify({
    tasks: [{ title: 'ok', due: '2026-02-31' }, { title: '' }, null, 5, { title: 'ok2', done: true }],
    reminders: [{ text: 'a', at: 'nada' }, { text: 'b', at: future }],
    habits: [{ name: 'h', goal: 99, log: ['2026-10-01', 'basura', '2026-10-01'] }, { name: '' }],
  }));
  const data = await new PlannerStore(weird).read();
  r.ok('datos raros se limpian: tareas', data.tasks.length === 2 && data.tasks[0].due === null && data.tasks[1].done === true);
  r.ok('datos raros se limpian: recordatorios y habitos', data.reminders.length === 1 && data.habits.length === 1 && data.habits[0].goal === 7 && data.habits[0].log.join() === '2026-10-01');
  r.ok('los ids invalidos se regeneran', data.tasks.every((x) => /^[0-9a-f-]{36}$/.test(x.id)));

  // Archivo editado a mano sin ids: los ids se inventan UNA vez y se guardan (antes cambiaban en cada lectura)
  const manual = path.join(dir, 'manual.json');
  fs.writeFileSync(manual, JSON.stringify({ tasks: [{ title: 'Sin id' }], habits: [{ name: 'Leer' }], reminders: [] }));
  const sm = new PlannerStore(manual);
  const first = await sm.read();
  const second = await sm.read();
  r.ok('sin ids en el archivo: la segunda lectura devuelve los mismos ids', first.tasks[0].id === second.tasks[0].id && first.habits[0].id === second.habits[0].id);
  r.ok('…y las acciones sobre esos elementos funcionan', (await sm.updateTask(first.tasks[0].id, { done: true })).done === true && (await sm.setHabitDay(first.habits[0].id, '2026-10-11', true)).log.length === 1);
  r.ok('…y los ids quedaron escritos en el archivo', JSON.parse(fs.readFileSync(manual, 'utf8')).tasks[0].id === first.tasks[0].id);
  r.ok('la marca interna no se guarda en el archivo', !('repaired' in JSON.parse(fs.readFileSync(manual, 'utf8'))));

  fs.rmSync(dir, { recursive: true, force: true });
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
