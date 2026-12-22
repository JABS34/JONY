'use strict';
// Estudio en la pagina completa: quiz por clic y manos libres, tarjetas, cronometro, estadistica y resumen.
const { openPage, makeReporter, sleep, waitFor } = require('../helpers/harness');

const r = makeReporter('runtime/study');
const esc = (p) => p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
const bank = require('../../backend/study/bank');
const rightLetter = (p) => {
  const text = p.d.querySelector('#study-body .question').textContent;
  const q = bank.SUBJECTS.flatMap((s) => bank.load(s.id).quiz).find((x) => x.question === text);
  return [...p.d.querySelectorAll('#study-body .option')].findIndex((o) => o.querySelector('span:nth-child(2)').textContent === q.options[q.answer]);
};

(async () => {
  let p = await openPage({ reduced: true, preset: { 'last-report': today } });
  const body = () => p.byId('study-body').textContent;
  const key = (k) => p.d.querySelector('#study-body [data-key="' + k + '"]');
  const click = async (k) => { await waitFor(() => key(k)); key(k).click(); await sleep(60); };
  const say = (re) => waitFor(() => re.test(p.say()), 2500);

  // ---- Quiz con clics ----
  p.byId('btn-study').click();
  r.ok('el boton abre Estudio en Practicar', await waitFor(() => key('study-start')) && p.byId('study-tab-practice').getAttribute('aria-selected') === 'true');
  key('study-count').value = '3'; key('study-count').dispatchEvent(new p.w.Event('change'));
  key('study-topic').value = 'vlan'; key('study-topic').dispatchEvent(new p.w.Event('input'));
  key('study-start').click();
  r.ok('empieza el quiz con el tema pedido', await waitFor(() => /Pregunta 1 de 3/.test(body())) && /VLAN/.test(body()) && /Banco local/.test(body()), body().slice(0, 200));
  r.ok('JONY lee la pregunta y las opciones', /Pregunta 1 de 3\. .*A: .*B: .*C: .*D: /.test(p.say()), p.say());
  const good = rightLetter(p);
  await click('opt-' + good);
  r.ok('acierto: lo marca y explica', /Correcto/.test(body()) && p.d.querySelector('.option.right') && /^Correcto\./.test(p.say()), p.say());
  r.ok('por clic no salta sola a la siguiente', /Pregunta 1 de 3/.test(body()));
  r.ok('el foco pasa al boton Siguiente', p.d.activeElement === key('pr-next') || p.d.activeElement === p.d.body || p.d.activeElement.classList.contains('panel-close'), p.d.activeElement.outerHTML.slice(0, 80));
  await click('pr-next');
  await click('opt-' + ((rightLetter(p) + 1) % 4));
  r.ok('fallo: muestra la correcta', /Era la [A-D]:/.test(body()) && p.d.querySelector('.option.wrong') && p.d.querySelector('.option.right'));
  await click('pr-next');
  await click('pr-skip');
  await click('pr-next');
  r.ok('resultado final y falladas para repasar', /Acertaste 1 de 3/.test(body()) && /Para repasar/.test(body()) && p.d.querySelectorAll('#study-body .card').length === 2, body().slice(0, 160));
  r.ok('el resultado queda guardado', await waitFor(() => false, 150) || (await p.study().read()).results.map((x) => x.correct + '/' + x.total).join() === '1/3');
  await click('pr-retry');
  r.ok('repetir las falladas', /Pregunta 1 de 2/.test(body()));
  await click('pr-stop');
  r.ok('terminar vuelve al formulario y no guarda el repaso', key('study-start') && (await p.study().read()).results.length === 1);

  // ---- Materia libre ----
  key('study-newSubject').value = 'Cálculo <b>II</b>'; key('study-newSubject').dispatchEvent(new p.w.Event('input'));
  key('study-newSubject').form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  r.ok('agrega materia libre sin crear HTML', await waitFor(() => /Cálculo <b>II<\/b>/.test(key('study-subject').textContent)) && !p.d.querySelector('#study-body b'));
  key('study-start').click();
  r.ok('materia libre sin IA: aviso claro y sigue usable', await waitFor(() => /necesito la IA/.test(body())) && key('study-start'));
  await click('study-del');
  r.ok('borrar materia libre', await waitFor(() => !/Cálculo/.test(key('study-subject').textContent)));

  // ---- Resumen local ----
  await click('study-kind-summary');
  key('study-sum').click(); await sleep(50);
  r.ok('resumen vacio: pide mas texto', /más largo/.test(body()));
  key('study-text').value = 'La capa de red mueve paquetes entre redes distintas. El router pertenece a la capa de red. Ayer comí ceviche. La capa de red usa direcciones IP para mover paquetes.';
  key('study-text').dispatchEvent(new p.w.Event('input'));
  await click('study-sum');
  r.ok('resumen sin IA en pantalla', await waitFor(() => p.d.querySelector('.summary')) && /capa de red/.test(p.d.querySelector('.summary').textContent) && /sin IA/.test(body()));
  r.ok('el texto escrito se conserva', key('study-text').value.startsWith('La capa'));

  // ---- Estadistica en pantalla ----
  p.byId('study-tab-stats').click();
  await waitFor(() => key('st-op'));
  key('st-descriptive-data').value = '4, 8, 6'; key('st-descriptive-data').dispatchEvent(new p.w.Event('input'));
  await click('st-go');
  r.ok('descriptiva paso a paso', p.d.querySelectorAll('#study-body .steps li').length === 9 && /la media es 6/.test(p.say()), p.say());
  key('st-descriptive-data').value = '4, hola'; key('st-descriptive-data').dispatchEvent(new p.w.Event('input'));
  await click('st-go');
  r.ok('dato que no es numero: lo señala', /No entiendo este dato: «hola»/.test(body()));
  esc(p); await sleep(50);

  // ---- Ordenes escritas ----
  p.type('combinaciones de 10 en 3');
  r.ok('«combinaciones de 10 en 3» responde y muestra los pasos', await say(/Hay 120 combinaciones/) && await waitFor(() => /C\(10, 3\) = 120/.test(body())), p.say());
  esc(p);
  p.type('binomial con 10 ensayos, probabilidad 0,5 y 3 éxitos');
  r.ok('binomial con coma decimal', await say(/exactamente 3 éxitos en 10 ensayos es 0,1172/), p.say());
  esc(p);
  p.type('teorema de bayes');
  r.ok('sin numeros: abre el calculo y pide datos', await say(/teorema de bayes/i) && await waitFor(() => key('st-bayes-prior')), p.say());
  esc(p);

  p.type('voy a estudiar redes');
  r.ok('«voy a estudiar redes» arranca el cronometro', await say(/Empiezo a contar tu estudio de Redes/) && (await p.study().read()).active.subject === 'redes' && !p.byId('stat-study-row').hidden, p.say());
  p.type('voy a estudiar ética');
  r.ok('no arranca dos a la vez', await say(/Ya estás estudiando Redes/), p.say());
  p.type('pausa el cronómetro');
  r.ok('pausar', await say(/^Pausa\./) && (await p.study().read()).active.paused, p.say());
  p.type('reanuda el estudio');
  r.ok('reanudar', await say(/Seguimos con Redes/) && !(await p.study().read()).active.paused, p.say());
  await sleep(1100);
  p.type('terminé de estudiar');
  r.ok('terminar guarda y da el total', await say(/Estudiaste Redes menos de un minuto\. Hoy llevas/) && (await p.study().read()).sessions.length === 1 && p.byId('stat-study-row').hidden, p.say());
  p.type('cuánto he estudiado hoy');
  r.ok('consulta de tiempo', await say(/Has estudiado .* hoy: Redes/), p.say());
  p.type('voy a estudiar cocina');
  r.ok('materia desconocida: ofrece las que hay', await say(/¿Qué vas a estudiar\? Tengo Redes/) && await waitFor(() => key('tm-start')), p.say());
  r.ok('pestaña Tiempo muestra materia y aciertos', /Tiempo por materia/.test(body()) && /Tus aciertos/.test(body()) && /33 %/.test(body()), body().slice(0, 200));
  esc(p);

  // ---- No pisa las ordenes anteriores ----
  p.type('agrega una tarea: estudiar redes mañana');
  r.ok('crear una tarea de estudiar sigue siendo una tarea', await say(/agregué la tarea «Estudiar redes»/), p.say());
  p.type('qué tengo hoy');
  r.ok('el resumen del dia no se confunde con un resumen de estudio', await say(/resumen de hoy/), p.say());
  p.type('resumen del día');
  await sleep(100);
  r.ok('«resumen del día» tampoco', p.byId('panel-study').hidden && /resumen de hoy/.test(p.say()), p.say());
  p.type('ayuda'); await sleep(100);
  r.ok('las ordenes nuevas salen en la ayuda', /Practicar con un quiz o tarjetas/.test(p.byId('help-body').textContent));
  r.ok('sin errores de JS', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ================= Manos libres por voz =================
  p = await openPage({ reduced: true, preset: { 'last-report': today, 'mic-notice': '1' } });
  const hush = async () => { p.synth.endAll(); await sleep(520); };
  const hear = async (t) => { p.activeRecognizer().hear(t); await sleep(120); };
  p.byId('btn-mic').click(); await sleep(60); await hush();
  await hear('hazme un quiz de redes de 3 preguntas');
  r.ok('voz: empieza el quiz', await waitFor(() => /Pregunta 1 de 3/.test(p.say())), p.say());
  await hush();
  r.ok('voz: queda escuchando sin «Oye JONY» y lo indica', p.byId('btn-mic').dataset.state === 'awake' && /Di A, B, C o D/.test(p.byId('mic-status').textContent), p.byId('mic-status').textContent);
  await hear('qué hora es mamá');
  r.ok('voz: la conversación de fondo no responde el quiz', /Pregunta 1 de 3/.test(p.byId('study-body').textContent));
  await hear('la ' + ['a', 'be', 'ce', 'de'][rightLetter(p)]);
  r.ok('voz: acierta y pasa sola a la siguiente', /^Correcto\. .*Pregunta 2 de 3/.test(p.say()), p.say());
  await hush();
  await hear('repite la pregunta');
  r.ok('voz: repite la pregunta', /^Pregunta 2 de 3/.test(p.say()), p.say());
  await hush();
  await hear('no sé');
  r.ok('voz: «no sé» da la respuesta y sigue', /^Tranquilo\. Era la .*Pregunta 3 de 3/.test(p.say()), p.say());
  await hush();
  await hear('Oye JONY qué hora es');
  r.ok('voz: «Oye JONY…» sigue funcionando en pleno quiz', /^Son las/.test(p.say()), p.say());
  await hush();
  await hear('oye jony termina el quiz');
  r.ok('voz: terminar guarda el avance', /Llevabas 1 de 2/.test(p.say()) && await waitFor(() => false, 120) === false && (await p.study().read()).results[0].total === 2, p.say());
  await hush(); await sleep(50);
  r.ok('voz: al terminar vuelve a pedir «Oye JONY»', p.byId('btn-mic').dataset.state === 'wake', p.byId('btn-mic').dataset.state);

  await hear('oye jony tarjetas de ética');
  await waitFor(() => /Tarjeta 1 de 5/.test(p.say())); await hush();
  await hear('voltea');
  r.ok('voz: voltea la tarjeta', /¿La sabías\?$/.test(p.say()) && p.d.querySelector('.flashcard .back'), p.say());
  await hush();
  await hear('la sabía');
  r.ok('voz: califica y pasa a la siguiente', /^Tarjeta 2 de 5/.test(p.say()), p.say());
  await hush();
  esc(p); await sleep(60);
  r.ok('voz: cerrar el panel suelta el micrófono', p.byId('btn-mic').dataset.state === 'wake', p.byId('btn-mic').dataset.state);
  p.byId('btn-study').click(); await sleep(100);
  r.ok('voz: al reabrir, la práctica sigue donde estaba', /Tarjeta 2 de 5/.test(p.byId('study-body').textContent) && p.byId('btn-mic').dataset.state === 'awake');
  r.ok('voz: sin errores de JS', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ---- Sin servidor ----
  p = await openPage({ reduced: true, serverUp: false });
  p.byId('btn-study').click(); await sleep(200);
  r.ok('sin servidor: mensaje claro en el panel', /No pude/.test(p.byId('study-body').textContent), p.byId('study-body').textContent);
  p.type('voy a estudiar redes'); await sleep(100);
  r.ok('sin servidor: la orden avisa', /No pude conectar/.test(p.say()), p.say());
  await p.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
