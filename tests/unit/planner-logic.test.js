'use strict';
// Fechas habladas, titulos, busqueda difusa, rachas y resumen del dia (funciones puras).
const path = require('path');
const Module = require('module');
const esbuild = require('esbuild');
const { makeReporter } = require('../helpers/harness');

function loadEsm(file) {
  const code = esbuild.buildSync({ entryPoints: [file], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
  const m = new Module(file);
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(code, file);
  return m.exports;
}
const P = path.resolve(__dirname, '../../frontend/js/planner');
const D = loadEsm(path.join(P, 'dates.js'));
const N = loadEsm(path.join(P, 'nlu.js'));
const H = loadEsm(path.join(P, 'habits-logic.js'));
const R = loadEsm(path.join(P, 'report.js'));
const r = makeReporter('unit/planner-logic');

// Ahora fijo: domingo 11 de octubre de 2026, 13:25 (hora local)
const NOW = new Date(2026, 9, 11, 13, 25, 0);
const at = (text, opts) => { const p = D.parseWhen(text, NOW); return D.resolveInstant(p, NOW, opts).at; };
const iso = (d) => (d ? D.dateKey(d) + ' ' + D.formatTime(d) : null);

// ---------- Claves de fecha ----------
r.ok('addDaysKey cruza fin de mes y de año', D.addDaysKey('2026-12-31', 1) === '2027-01-01' && D.addDaysKey('2026-03-01', -1) === '2026-02-28');
r.ok('addDaysKey en febrero bisiesto', D.addDaysKey('2028-02-28', 1) === '2028-02-29');
r.ok('weekdayOfKey: 2026-10-11 es domingo', D.weekdayOfKey('2026-10-11') === 0);
r.ok('formatDayLong', D.formatDayLong('2026-10-11', NOW) === 'hoy' && D.formatDayLong('2026-10-12', NOW) === 'mañana' && D.formatDayLong('2026-10-14', NOW) === 'el miércoles 14 de octubre');

// ---------- Fechas y horas habladas ----------
const cases = [
  ['mañana a las 5 de la tarde', '2026-10-12 17:00'],
  ['mañana a las 8 de la mañana', '2026-10-12 08:00'],
  ['mañana a las 17:30', '2026-10-12 17:30'],
  ['mañana a las cinco y media', '2026-10-12 17:30'],
  ['hoy a las 8 de la noche', '2026-10-11 20:00'],
  ['hoy a las 11 de la noche', '2026-10-11 23:00'],
  ['a las 12 de la noche', '2026-10-12 00:00'],
  ['pasado mañana a las 3 pm', '2026-10-13 15:00'],
  ['el lunes a las 7 am', '2026-10-12 07:00'],
  ['el domingo a las 10 de la mañana', '2026-10-18 10:00'],
  ['el viernes', '2026-10-16 09:00'],
  ['el 15 de octubre a las 9 de la mañana', '2026-10-15 09:00'],
  ['el 3 de octubre', '2027-10-03 09:00'],
  ['el 20 de noviembre de 2026 a las 6 de la tarde', '2026-11-20 18:00'],
  ['a las 5', '2026-10-11 17:00'],
  ['a las 3', '2026-10-11 15:00'],
  ['a las 9', '2026-10-11 21:00'],
  ['a las 12', '2026-10-12 12:00'],
  ['a las 2 menos cuarto de la tarde', '2026-10-11 13:45'],
  ['a las 4 y cuarto de la tarde', '2026-10-11 16:15'],
  ['al mediodía', '2026-10-12 12:00'],
  ['esta noche', '2026-10-11 21:00'],
  ['esta tarde a las 6', '2026-10-11 18:00'],
  ['el 20', '2026-10-20 09:00'],
  ['el 5 a las 4 de la tarde', '2026-11-05 16:00'],
  ['en 3 días', '2026-10-14 09:00'],
  ['en una semana', '2026-10-18 09:00'],
];
for (const [text, want] of cases) r.ok('«' + text + '» -> ' + want, iso(at(text)) === want, iso(at(text)));

const rel = (text) => { const e = D.resolveInstant(D.parseWhen(text, NOW), NOW).at; return e ? Math.round((e - NOW) / 60000) : null; };
r.ok('«ayer a las 5» es una fecha pasada', D.resolveInstant(D.parseWhen('ayer a las 5', NOW), NOW).past === true && D.parseWhen('ayer a las 5', NOW).date === '2026-10-10');
r.ok('«en 10 minutos» = +10 min', rel('en 10 minutos') === 10);
r.ok('«dentro de dos horas» = +120 min', rel('dentro de dos horas') === 120);
r.ok('«en media hora» = +30 min', rel('en media hora') === 30);
r.ok('«en una hora» = +60 min', rel('en una hora') === 60);
r.ok('sin fecha ni hora = null', D.parseWhen('sacar la basura', NOW).hasWhen === false && at('sacar la basura') === null);
r.ok('fecha pasada explicita se marca como pasada', D.resolveInstant(D.parseWhen('el 3 de octubre de 2026 a las 8 de la mañana', NOW), NOW).past === true);
r.ok('31 de febrero no se interpreta', D.parseWhen('el 31 de febrero', NOW).date === null);
r.ok('«de la mañana» no se confunde con «mañana» (fecha)', D.parseWhen('a las 8 de la mañana', NOW).date === null);

// ---------- Titulos ----------
const taskPrefix = N.TASK_PREFIX;
const title = (t, re = taskPrefix) => N.extractTitle(t, re, NOW).title;
r.ok('titulo: agrega una tarea ...', title('Agrégame una tarea: entregar el informe de redes para mañana') === 'Entregar el informe de redes');
r.ok('titulo: conserva tildes y mayusculas del texto', title('Anota una tarea llamar a Mamá a las 5 de la tarde') === 'Llamar a Mamá');
r.ok('titulo: sin fecha', title('crea una tarea estudiar estadística') === 'Estudiar estadística');
r.ok('titulo: tengo que ...', title('tengo que lavar la ropa mañana', N.TENGO_QUE_PREFIX) === 'Lavar la ropa');
r.ok('titulo recordatorio: recuérdame que ...', title('Recuérdame que llame a mamá mañana a las 5 de la tarde', N.REMINDER_PREFIX) === 'Llame a mamá');
r.ok('titulo recordatorio: avísame de ...', title('avísame de la reunión en 10 minutos', N.REMINDER_PREFIX) === 'Reunión');
r.ok('titulo habito: crea un hábito de ...', title('crea un hábito de leer 20 minutos', N.HABIT_PREFIX) === 'Leer 20 minutos');
r.ok('titulo: «nueva tarea comprar pan hoy»', title('nueva tarea comprar pan hoy') === 'Comprar pan');
r.ok('titulo vacio si solo hay orden', title('agrega una tarea') === '');
r.ok('consulta de busqueda conserva mayusculas y quita el alcance', N.extractSearchQuery('busca Redes en mis tareas') === 'Redes' && N.extractSearchQuery('busca en mis notas el examen de Ana') === 'examen de Ana' && N.extractSearchQuery('buscar') === '');
r.ok('extractHabit: nombre y meta', JSON.stringify(N.extractHabit('crea un hábito de leer 3 veces por semana')) === JSON.stringify({ name: 'Leer', goal: 3 }) && N.extractHabit('nuevo hábito hacer ejercicio todos los días').goal === 7 && N.extractHabit('crea un hábito').name === '');
r.ok('removeSpans', N.removeSpans('hola mundo cruel', [[5, 11]]) === 'hola cruel');
r.ok('cleanTitle quita conectores sueltos', N.cleanTitle('para entregar el informe de') === 'Entregar el informe');
r.ok('cleanTitle limita a 200', N.cleanTitle('x'.repeat(400)).length === 200);

// ---------- Buscar por lo que dijiste ----------
const tasks = [{ title: 'Entregar informe de redes' }, { title: 'Estudiar estadística' }, { title: 'Comprar pan' }, { title: 'Estudiar redes' }];
const text = (x) => x.title;
r.ok('findBest: coincidencia unica', N.findBest(tasks, 'el informe', text).item.title === 'Entregar informe de redes');
r.ok('findBest: ignora plurales y tildes', N.findBest(tasks, 'estadistica', text).item.title === 'Estudiar estadística');
r.ok('findBest: ambigua si empatan', Boolean(N.findBest(tasks, 'estudiar', text).ambiguous));
r.ok('findBest: sin coincidencia = null', N.findBest(tasks, 'lavar el carro', text) === null);
r.ok('findBest: palabras de relleno no cuentan', N.findBest(tasks, 'marca como hecha la tarea de comprar pan', text).item.title === 'Comprar pan');
r.ok('findBest: consulta vacia = null', N.findBest(tasks, 'la tarea', text) === null);
r.ok('joinList / plural', N.joinList(['a', 'b', 'c']) === 'a, b y c' && N.plural(1, 'tarea', 'tareas') === '1 tarea' && N.plural(3, 'tarea', 'tareas') === '3 tareas');

// ---------- Rachas ----------
const today = '2026-10-11';
r.ok('racha: 3 dias seguidos incluyendo hoy', H.computeStreak(['2026-10-09', '2026-10-10', '2026-10-11'], today) === 3);
r.ok('racha: hoy sin marcar sigue viva desde ayer', H.computeStreak(['2026-10-09', '2026-10-10'], today) === 2);
r.ok('racha: un hueco la corta', H.computeStreak(['2026-10-07', '2026-10-10', '2026-10-11'], today) === 2);
r.ok('racha: sin ayer ni hoy = 0', H.computeStreak(['2026-10-08'], today) === 0);
r.ok('racha: vacia = 0', H.computeStreak([], today) === 0);
r.ok('mejor racha historica', H.bestStreak(['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-10', '2026-09-11']) === 3);
r.ok('semana: cuenta 7 dias hacia atras', H.weekCount(['2026-10-11', '2026-10-09', '2026-10-05', '2026-10-04'], today) === 3);
const strip = H.lastDays(['2026-10-11'], today, 28);
r.ok('lastDays: 28 dias terminando hoy', strip.length === 28 && strip[27].key === today && strip[27].done === true && strip[0].key === '2026-09-14');

// ---------- Resumen del dia ----------
const iso2 = (h, m) => new Date(2026, 9, 11, h, m).toISOString();
const full = R.buildReport({
  now: NOW,
  tasks: [{ title: 'Entregar informe', due: '2026-10-11', done: false }, { title: 'Estudiar redes', due: '2026-10-11', done: false }, { title: 'Vieja', due: '2026-10-05', done: false }, { title: 'Hecha', due: '2026-10-11', done: true }],
  reminders: [{ text: 'Llamar a mamá', at: iso2(17, 0), fired: false }, { text: 'Ya pasó', at: iso2(8, 0), fired: false }],
  habits: [{ name: 'Ejercicio', log: ['2026-10-09', '2026-10-10'] }, { name: 'Leer', log: ['2026-10-11'] }],
  missed: [{ text: 'Pagar internet' }],
});
r.ok('resumen: fecha', full.startsWith('Este es tu resumen de hoy, domingo 11 de octubre.'), full);
r.ok('resumen: tareas de hoy sin las hechas', /Tienes 2 tareas para hoy: Entregar informe y Estudiar redes\./.test(full), full);
r.ok('resumen: atrasadas', /tienes 1 tarea atrasada: Vieja\./.test(full), full);
r.ok('resumen: recordatorios futuros de hoy', /Recordatorios de hoy: Llamar a mamá a las 17:00\./.test(full) && !/Ya pasó a las/.test(full), full);
r.ok('resumen: recordatorios perdidos', /Mientras no estaba se pasó un recordatorio: Pagar internet\./.test(full), full);
r.ok('resumen: habitos pendientes y racha', /Hábitos pendientes de hoy: Ejercicio\./.test(full) && /mejor racha es de 2 días con Ejercicio/.test(full), full);
r.ok('resumen: termina con una frase motivadora', R.PHRASES.some((p) => full.endsWith(p)), full);
const empty = R.buildReport({ now: NOW });
r.ok('resumen: agenda libre', /Tu agenda está libre/.test(empty), empty);
r.ok('frase del dia es estable para un mismo dia', R.phraseFor(NOW) === R.phraseFor(new Date(2026, 9, 11, 23, 0)));
r.finish();
