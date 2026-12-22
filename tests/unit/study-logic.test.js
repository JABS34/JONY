'use strict';
// Estudio sin pantalla: banco, validacion de la IA, almacen, resumen local, respuestas habladas y motor de practica.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { makeReporter } = require('../helpers/harness');
const { loadModule } = require('../helpers/esm');
const bank = require('../../backend/study/bank');
const V = require('../../backend/study/validate');
const { parseJsonObject } = require('../../backend/ai/task');
const { summarizeLocally } = require('../../backend/study/local-summary');
const { StudyStore } = require('../../backend/study/store');

const r = makeReporter('unit/study-logic');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jony-study-'));
const code = (p) => p.then(() => 'ok', (e) => e.code || e.message);

(async () => {
  // ---- Banco ----
  for (const s of bank.SUBJECTS) {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../../backend/study/bank', s.id + '.json'), 'utf8'));
    const ok = bank.load(s.id);
    r.ok('banco de ' + s.id + ': completo y bien formado', ok.quiz.length === raw.quiz.length && ok.cards.length === raw.cards.length && ok.quiz.length >= 15 && ok.cards.length >= 10, ok.quiz.length + '/' + raw.quiz.length);
    r.ok('banco de ' + s.id + ': sin preguntas repetidas', new Set(raw.quiz.map((q) => V.fold(q.question))).size === raw.quiz.length && new Set(raw.cards.map((c) => V.fold(c.front))).size === raw.cards.length);
  }
  const byQ = new Map(bank.load('redes').quiz.map((q) => [q.question, q.options[q.answer]]));
  let kept = true; const spots = new Set();
  for (let i = 0; i < 60; i++) for (const q of bank.draw('redes', 'quiz', 5).items) { kept = kept && q.options[q.answer] === byQ.get(q.question); spots.add(q.answer); }
  r.ok('al barajar, la respuesta correcta sigue siendo la correcta', kept && spots.size === 4);
  const vlan = bank.draw('redes', 'quiz', 3, 'VLAN');
  r.ok('un tema del banco sale primero', vlan.topicFound && /VLAN/.test(vlan.items[0].question));
  r.ok('una materia fuera del banco no lee archivos ajenos', bank.load('../../../package').quiz.length === 0);

  // ---- Validacion estricta de lo que devuelve la IA ----
  const q = (n, extra = {}) => ({ question: 'Pregunta ' + n, options: ['a', 'b', 'c', 'd'], answer: 1, why: 'porque sí', ...extra });
  const batch = (items) => V.validateBatch({ items }, 'quiz', 3);
  r.ok('lote valido', batch([q(1), q(2), q(3)]).length === 3);
  r.ok('si manda de mas, se recorta', V.validateBatch({ items: [q(1), q(2), q(3), q(4)] }, 'quiz', 3).length === 3);
  const bad = {
    'menos preguntas': [q(1), q(2)], 'tres opciones': [q(1), q(2), q(3, { options: ['a', 'b', 'c'] })], 'opciones repetidas': [q(1), q(2), q(3, { options: ['a', 'A', 'c', 'd'] })],
    'indice fuera de rango': [q(1), q(2), q(3, { answer: 4 })], 'indice como texto': [q(1), q(2), q(3, { answer: '1' })], 'clave de mas': [q(1), q(2), q(3, { html: '<b>' })],
    'texto larguisimo': [q(1), q(2), q(3, { question: 'x'.repeat(301) })], 'sin explicacion': [q(1), q(2), q(3, { why: '' })], 'pregunta repetida': [q(1), q(2), q(2)], 'elemento nulo': [q(1), q(2), null],
  };
  for (const [name, items] of Object.entries(bad)) r.ok('rechaza: ' + name, batch(items) === null);
  r.ok('rechaza claves extra en la raiz', V.validateBatch({ items: [q(1), q(2), q(3)], extra: 1 }, 'quiz', 3) === null);
  r.ok('JSON entre comillas de codigo se acepta; con charla alrededor no', parseJsonObject('```json\n{"a":1}\n```').a === 1 && parseJsonObject('Claro: {"a":1}') === null && parseJsonObject('[1]') === null && parseJsonObject('{"a":') === null);

  // ---- Resumen local ----
  const text = 'La red es un conjunto de equipos conectados. Los equipos de la red comparten datos. Ayer llovió mucho en la ciudad. Los datos de la red viajan en paquetes. El gato duerme en casa siempre.';
  const s = summarizeLocally(text);
  r.ok('resumen local: elige lo central, textual y en orden', /conjunto de equipos/.test(s) && !/gato|llovió/.test(s) && s.split('\n').every((l) => text.includes(l.slice(2))), s);
  r.ok('resumen local: texto sin frases no rompe', typeof summarizeLocally('1 2 3 4') === 'string');

  // ---- Almacen y cronometro ----
  let now = new Date(2026, 9, 12, 10, 0, 0).getTime();
  const file = path.join(tmp, 's.json');
  const store = new StudyStore(file, { clock: () => now });
  r.ok('trae las 5 materias', (await store.read()).subjects.length === 5);
  const { subject } = await store.addSubject('  Cálculo   II ');
  r.ok('materia libre con nombre limpio', subject.name === 'Cálculo II' && subject.custom);
  r.ok('repetida (sin tildes ni mayusculas) no se duplica', (await store.addSubject('calculo ii')).duplicate && (await store.addSubject('REDES')).duplicate);
  r.ok('nombre vacio = empty', (await code(store.addSubject('  '))) === 'empty');
  await store.timer('start', 'redes');
  r.ok('no deja dos cronometros a la vez', (await code(store.timer('start', 'etica'))) === 'running');
  now += 600e3; await store.timer('pause');
  now += 3600e3; r.ok('en pausa no cuenta', (await store.read()).active.seconds === 600);
  await store.timer('resume'); now += 300e3;
  r.ok('pausar dos veces o reanudar dos veces no suma de mas', await (async () => { await store.timer('resume'); return (await store.read()).active.seconds === 900; })());
  const reopened = new StudyStore(file, { clock: () => now });
  r.ok('sobrevive a cerrar y abrir JONY', (await reopened.read()).active.seconds === 900);
  let out = await store.timer('stop');
  r.ok('al terminar guarda la sesion', out.saved.seconds === 900 && out.state.sessions[0].seconds === 900 && out.state.sessions[0].date === '2026-10-12' && out.state.active === null);
  r.ok('detener sin cronometro = idle', (await code(store.timer('stop'))) === 'idle');
  await store.timer('start', subject.id); now += 20 * 3600e3;
  r.ok('no deja borrar la materia en uso', (await code(store.removeSubject(subject.id))) === 'busy');
  out = await store.timer('stop');
  r.ok('olvidado toda la noche: guarda 6 horas y avisa', out.saved.seconds === 21600 && out.saved.capped);
  await store.timer('start', 'redes'); now += 5e3; out = await store.timer('cancel');
  r.ok('descartar no guarda', out.saved === null && out.state.sessions.length === 2);
  await store.addResult({ subject: subject.id, kind: 'quiz', correct: 3, total: 5 });
  const after = await store.removeSubject(subject.id);
  r.ok('borrar materia libre borra su historial', after.subjects.length === 5 && after.sessions.length === 1 && after.results.length === 0);
  r.ok('las materias fijas no se borran', (await code(store.removeSubject('redes'))) === 'notfound');
  fs.writeFileSync(file, JSON.stringify({ sessions: [{ subject: 'redes', date: '2026-02-31', seconds: 5 }, { subject: 'redes', date: '2026-10-01', seconds: -4 }, { subject: 'redes', date: '2026-10-01', seconds: 60 }], active: { subject: 'x' }, results: [{ subject: 'redes', kind: 'quiz', correct: 9, total: 5, at: 'x' }] }));
  const dirty = await store.read();
  r.ok('archivo editado a mano: descarta lo invalido', dirty.sessions.length === 1 && dirty.active === null && dirty.results.length === 0);

  // ---- Frases y respuestas habladas ----
  const P = await loadModule('js/study/parse.js');
  const subjects = [...bank.SUBJECTS, { id: 'c1', name: 'Base de datos', custom: true }];
  r.ok('materia por voz', P.findSubject('hazme un quiz de redes', subjects) === 'redes' && P.findSubject('voy a estudiar desarrollo de software', subjects) === 'software' && P.findSubject('tarjetas de UI UX', subjects) === 'uiux' && P.findSubject('quiz de ética profesional', subjects) === 'etica' && P.findSubject('estudiar base de datos', subjects) === 'c1' && P.findSubject('quiz de cocina', subjects) === null);
  r.ok('cantidad y tema', P.findCount('quiz de diez preguntas') === 10 && P.findCount('quiz de 50 preguntas') === 15 && P.findCount('quiz de redes') === null && P.findTopic('quiz de redes sobre subredes.') === 'subredes');
  const options = ['La capa de red', 'La capa de enlace', 'La capa de transporte', 'Siete'];
  const a = (t) => P.parseAnswer(t, options);
  r.ok('letras como las oye el navegador', a('A') === 0 && a('la be') === 1 && a('opción C') === 2 && a('de') === 3 && a('la segunda') === 1 && a('es la d') === 3);
  r.ok('decir la opcion completa o en parte', a('la capa de transporte') === 2 && a('capa de enlace') === 1 && a('siete') === 3);
  r.ok('ambiguo o ajeno: no responde por ti', a('capa') === -1 && a('la capa') === -1 && a('qué calor hace hoy') === -1 && a('') === -1);
  r.ok('controles', P.parseControl('No sé') === 'unknown' && P.parseControl('repite la pregunta') === 'repeat' && P.parseControl('termina el quiz') === 'stop' && P.parseControl('La sabía') === 'known' && P.parseControl('no la sabía') === 'unknown' && P.parseControl('para mañana') === null);

  // ---- Motor de practica ----
  const S = await loadModule('js/study/session.js');
  const ses = S.createSession({ subject: 'redes', kind: 'quiz', source: 'bank', items: [q(1), q(2)] });
  r.ok('no avanza sin responder', ses.next() === false);
  ses.answer(1); r.ok('responder dos veces no cuenta doble', ses.answer(1) === null && ses.correct === 1);
  ses.next(); ses.answer(-1); ses.next();
  r.ok('al final: aciertos y falladas', ses.finished && ses.correct === 1 && ses.missed.length === 1 && ses.item === null && /1 de 2/.test(S.finalSpeech(ses)));
  const cards = S.createSession({ subject: 'redes', kind: 'cards', source: 'bank', items: [{ front: 'F', back: 'B' }] });
  r.ok('tarjeta: no se califica sin ver la respuesta', cards.grade(true) === false && cards.reveal() && cards.grade(true) && cards.correct === 1);

  const T = await loadModule('js/study/totals.js');
  const sessions = [{ subject: 'redes', date: '2026-10-11', seconds: 100 }, { subject: 'redes', date: '2026-10-12', seconds: 50 }, { subject: 'etica', date: '2026-10-14', seconds: 70 }];
  r.ok('la semana empieza el lunes', T.weekStart('2026-10-14') === '2026-10-12' && T.weekStart('2026-10-18') === '2026-10-12' && T.sumSeconds(T.totals(sessions, '2026-10-14', 'week')) === 120 && T.sumSeconds(T.totals(sessions, '2026-10-14', 'today')) === 70 && T.totals(sessions, '2026-10-14', 'all')[0].seconds === 150);
  r.ok('rendimiento: primero lo mas flojo', T.performance([{ subject: 'redes', correct: 5, total: 5 }, { subject: 'etica', correct: 1, total: 5 }])[0].subject === 'etica');
  fs.rmSync(tmp, { recursive: true, force: true });
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
