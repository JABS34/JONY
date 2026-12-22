'use strict';
// Agenda completa en la pagina real (jsdom + servidor real): voz/texto, alarma, resumen, buscador, panel y calendario.
const { openPage, makeReporter, sleep } = require('../helpers/harness');

const r = makeReporter('runtime/planner');
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const today = key(new Date());
const tomorrow = key(addDays(1));

async function waitFor(fn, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(40); }
  return false;
}
const say = (p, re) => waitFor(() => re.test(p.say()), 2500);
const key2 = (p, k) => Array.from(p.d.querySelectorAll('[data-key]')).find((n) => n.dataset.key === k);
const esc = (p) => p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

(async () => {
  // ================= Tareas, habitos y consultas (todo por texto) =================
  let p = await openPage({ reduced: true, preset: { 'last-report': today } });
  const plan = () => p.planner().read();

  p.type('agrégame una tarea: entregar el informe de redes mañana');
  r.ok('agregar tarea: JONY confirma con fecha', await say(p, /Listo, agregué la tarea «Entregar el informe de redes» para mañana\./), p.say());
  let data = await plan();
  r.ok('agregar tarea: se guarda con titulo limpio y fecha de mañana', data.tasks.length === 1 && data.tasks[0].title === 'Entregar el informe de redes' && data.tasks[0].due === tomorrow, JSON.stringify(data.tasks));
  p.type('anota una tarea comprar pan');
  await say(p, /«Comprar pan»\./);
  data = await plan();
  r.ok('agregar tarea sin fecha', data.tasks.length === 2 && data.tasks[1].due === null);
  p.type('agrega una tarea');
  r.ok('«agrega una tarea» sola pregunta cual', await say(p, /¿Qué tarea quieres agregar\?/), p.say());
  r.ok('…y no crea nada', (await plan()).tasks.length === 2);

  p.type('qué tareas tengo');
  r.ok('listar tareas pendientes', await say(p, /Tienes 2 tareas pendientes: .*Entregar el informe de redes.*mañana.*Comprar pan/), p.say());
  p.type('tareas para mañana');
  r.ok('listar tareas de mañana', await say(p, /Tienes 1 tarea para mañana: Entregar el informe/), p.say());
  p.type('qué tareas tengo para hoy');
  r.ok('sin tareas para hoy', await say(p, /No tienes tareas para hoy\./), p.say());
  p.type('qué tengo mañana');
  r.ok('«qué tengo mañana» lista el dia', await say(p, /Para mañana tienes 1 tarea: Entregar el informe de redes\./), p.say());

  p.type('ya terminé el informe');
  r.ok('«ya terminé el informe» completa la tarea', await say(p, /Tarea completada: Entregar el informe de redes/), p.say());
  data = await plan();
  r.ok('…y queda hecha en el servidor', data.tasks.find((t) => /informe/.test(t.title)).done === true);

  p.type('crea un hábito de hacer ejercicio 4 veces por semana');
  r.ok('crear habito con meta', await say(p, /creé el hábito «Hacer ejercicio» con meta de 4 días por semana/), p.say());
  data = await plan();
  r.ok('habito guardado (meta 4)', data.habits.length === 1 && data.habits[0].goal === 4 && data.habits[0].name === 'Hacer ejercicio');
  p.type('ya hice ejercicio');
  r.ok('«ya hice ejercicio» marca el habito de hoy', await say(p, /Anotado: Hacer ejercicio hoy\. Es el primer día de tu racha\./), p.say());
  data = await plan();
  r.ok('…y queda en el registro de hoy', data.habits[0].log.join() === today, data.habits[0].log.join());
  p.type('cómo van mis hábitos');
  r.ok('estado de habitos con racha', await say(p, /Hacer ejercicio: racha de 1 día, 1 de 4 esta semana, hecho hoy/), p.say());
  p.type('ya hice la tarea de comprar pan');
  r.ok('si coincide una tarea, marca la tarea', await say(p, /Tarea completada: Comprar pan/), p.say());
  p.type('ya terminé el viaje a Marte');
  r.ok('si no encuentra nada, lo dice', await say(p, /No encontré una tarea ni un hábito parecido a «el viaje a Marte»/), p.say());

  p.type('borra las tareas hechas');
  r.ok('borrar tareas hechas', await say(p, /Borré 2 tareas hechas\./), p.say());
  r.ok('…ya no quedan tareas', (await plan()).tasks.length === 0);
  p.type('agrega una tarea llamar al doctor');
  await say(p, /«Llamar al doctor»/);
  p.type('borra la tarea del doctor');
  r.ok('borrar una tarea por nombre', await say(p, /Listo, borré la tarea «Llamar al doctor»\./), p.say());

  // ---- Recordatorios (crear, listar, cancelar, validar) ----
  p.type('recuérdame llamar a mamá mañana a las 5 de la tarde');
  r.ok('crear recordatorio con fecha y hora', await say(p, /Listo, te recordaré «Llamar a mamá» mañana a las 17:00\./), p.say());
  data = await plan();
  const at = new Date(data.reminders[0].at);
  r.ok('…guardado a las 17:00 de mañana en hora local', key(at) === tomorrow && at.getHours() === 17 && at.getMinutes() === 0, data.reminders[0].at);
  p.type('recuérdame sacar la basura');
  r.ok('sin hora: pide cuando y no crea nada', await say(p, /¿Para cuándo\?/) && (await plan()).reminders.length === 1, p.say());
  p.type('recuérdame algo ayer a las 5');
  r.ok('hora pasada: lo rechaza', await say(p, /Esa hora ya pasó/) && (await plan()).reminders.length === 1, p.say());
  p.type('qué recordatorios tengo');
  r.ok('listar recordatorios', await say(p, /Tienes 1 recordatorio: Llamar a mamá mañana a las 17:00\./), p.say());
  p.type('cancela el recordatorio de mamá');
  r.ok('cancelar recordatorio', await say(p, /cancelé el recordatorio «Llamar a mamá»/) && (await plan()).reminders.length === 0, p.say());

  // ---- Las ordenes viejas y la memoria siguen funcionando ----
  p.type('qué hora es');
  r.ok('«qué hora es» sigue siendo la hora', await say(p, /^Son las \d{2}:\d{2}/), p.say());
  p.type('ver portafolio');
  r.ok('«ver portafolio» sigue abriendo el portafolio', await waitFor(() => !p.byId('panel-portfolio').hidden), p.say());
  esc(p); await sleep(50);
  p.type('recuerda que mi examen de redes es el viernes');
  await sleep(300);
  r.ok('«recuerda que…» sigue siendo memoria, no recordatorio', (await p.store().read()).facts.length === 1 && (await plan()).reminders.length === 0);
  p.type('qué es una tarea en scrum');
  await sleep(250);
  r.ok('una pregunta general no se confunde con «mis tareas»', !/Tienes|No tienes tareas/.test(p.say()), p.say());
  p.type('qué tengo que estudiar para el examen');
  await sleep(250);
  r.ok('«qué tengo que estudiar…» no se confunde con el resumen del dia', !/resumen de hoy|Para (hoy|mañana)/.test(p.say()), p.say());

  // ---- Buscador ----
  p.type('busca redes en mis notas');
  r.ok('buscar por voz abre el panel y lo dice', await waitFor(() => !p.byId('panel-search').hidden) && await say(p, /Encontré 1 resultado para «redes»: mi examen de redes es el viernes/i), p.say());
  r.ok('el panel muestra la nota', /Notas \(memoria\)/.test(p.byId('search-body').textContent) && /examen de redes/.test(p.byId('search-body').textContent));
  const searchFor = (text) => {
    p.byId('search-input').value = text; // el formulario se redibuja tras cada busqueda: se vuelve a buscar el campo
    p.byId('search-body').querySelector('form').dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  };
  searchFor('javascript');
  r.ok('buscar desde el formulario encuentra el portafolio', await waitFor(() => /Portafolio/.test(p.byId('search-body').textContent) && /JavaScript/.test(p.byId('search-body').textContent)), p.byId('search-body').textContent.slice(0, 100));
  searchFor('<img src=x onerror=alert(1)>');
  await waitFor(() => /No encontré nada/.test(p.byId('search-body').textContent));
  r.ok('buscar texto hostil no crea HTML', p.d.querySelectorAll('#search-body img').length === 0 && /No encontré nada/.test(p.byId('search-body').textContent));
  esc(p); await sleep(50);
  r.ok('sin errores de JS en todo el flujo', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ================= Panel "Mi dia": pestanas, formularios, habitos y calendario =================
  p = await openPage({
    reduced: true,
    preset: { 'last-report': today },
    planner: {
      tasks: [{ title: 'Estudiar estadística', due: today, done: false }, { title: 'Pagar internet', due: key(addDays(-2)), done: false }, { title: 'Sin fecha', done: true }],
      reminders: [],
      habits: [{ name: 'Leer', goal: 5, log: [key(addDays(-2)), key(addDays(-1)), today] }],
    },
  });
  p.type('abre mis tareas');
  r.ok('«abre mis tareas» abre el panel en Tareas', await waitFor(() => !p.byId('panel-planner').hidden) && p.byId('tab-tasks').getAttribute('aria-selected') === 'true');
  await sleep(150);
  const body = () => p.byId('planner-body').textContent;
  r.ok('lista pendientes y marca las atrasadas', /Pendientes \(2\)/.test(body()) && /Atrasada · el /.test(body()) && /Hechas \(1\)/.test(body()), body().slice(0, 160));
  r.ok('el panel tiene roles de pestanas accesibles', p.d.querySelectorAll('#planner-tabs [role="tab"]').length === 4 && p.byId('planner-body').getAttribute('aria-labelledby') === 'tab-tasks');
  r.ok('el fondo queda bloqueado mientras el panel esta abierto', p.byId('stage').inert === true);

  // formulario: agregar tarea con el teclado
  const ti = p.byId('task-input');
  ti.value = 'Preparar exposición de ética';
  ti.form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  r.ok('formulario: agrega la tarea y se ve en la lista', await waitFor(() => /Preparar exposición de ética/.test(body())) && (await p.planner().read()).tasks.length === 4);
  r.ok('formulario: el campo se vacia tras guardar', p.byId('task-input').value === '');
  const cb = [...p.d.querySelectorAll('#planner-body input[type="checkbox"]')].find((c) => /Estudiar estadística/.test(c.getAttribute('aria-label')));
  cb.checked = true; cb.dispatchEvent(new p.w.Event('change', { bubbles: true }));
  r.ok('casilla: completa la tarea', await waitFor(async () => (await p.planner().read()).tasks.find((t) => t.title === 'Estudiar estadística').done === true));

  // lo que escribes no se pierde si la pantalla se redibuja
  p.byId('task-input').value = 'borrador a medias';
  p.byId('task-input').focus();
  await p.planner().read();
  p.w.document.dispatchEvent(new p.w.Event('noop'));
  const state = await import('node:url'); void state;
  p.byId('tab-tasks').dispatchEvent(new p.w.Event('click')); // vuelve a dibujar la pestana
  await sleep(80);
  r.ok('al redibujar se conserva lo escrito y el foco', p.byId('task-input').value === 'borrador a medias' && p.d.activeElement === p.byId('task-input'), p.byId('task-input').value);

  // teclado en pestanas
  p.byId('tab-tasks').dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  r.ok('flecha derecha pasa a Recordatorios', await waitFor(() => p.byId('tab-reminders').getAttribute('aria-selected') === 'true') && /Recordatorios suenan|suenan y se dicen/.test(body()));
  const when = new Date(Date.now() + 3600000);
  const local = when.getFullYear() + '-' + pad(when.getMonth() + 1) + '-' + pad(when.getDate()) + 'T' + pad(when.getHours()) + ':' + pad(when.getMinutes());
  p.byId('rem-text').value = 'Reunión de grupo';
  p.byId('rem-at').value = local;
  p.byId('rem-text').form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  r.ok('formulario de recordatorios guarda en hora local', await waitFor(async () => { const d = await p.planner().read(); return d.reminders.length === 1 && Math.abs(Date.parse(d.reminders[0].at) - when.setSeconds(0, 0)) < 61000; }));
  p.byId('rem-text').value = 'Ya pasó';
  p.byId('rem-at').value = '2020-01-01T10:00';
  p.byId('rem-text').form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(100);
  r.ok('rechaza una hora pasada', /ya pasó/.test(body()) && (await p.planner().read()).reminders.length === 1);

  // habitos
  p.byId('tab-reminders').dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  r.ok('pestana Habitos: racha de 3 dias y progreso', await waitFor(() => /Racha: 3 días/.test(body()) && /Esta semana: 3 de 5/.test(body())), body().slice(0, 140));
  r.ok('…con tira de 28 dias (3 hechos) y barra de progreso', p.d.querySelectorAll('#planner-body .strip .day').length === 28 && p.d.querySelectorAll('#planner-body .strip .day.done').length === 3 && p.d.querySelector('#planner-body [role="progressbar"]').getAttribute('aria-valuenow') === '3');
  const markBtn = [...p.d.querySelectorAll('#planner-body button')].find((b) => /Desmarcar hoy/.test(b.textContent));
  markBtn.click();
  r.ok('«Desmarcar hoy» actualiza racha (vuelve a 2 desde ayer)', await waitFor(() => /Racha: 2 días/.test(body())), body().slice(0, 140));
  p.byId('habit-input').value = 'Hacer ejercicio';
  p.byId('habit-goal').value = '3';
  p.byId('habit-input').form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  r.ok('formulario crea un habito con meta', await waitFor(async () => (await p.planner().read()).habits.some((h) => h.name === 'Hacer ejercicio' && h.goal === 3)));

  // calendario
  p.byId('tab-habits').dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  r.ok('pestana Calendario: cuadricula del mes con hoy marcado', await waitFor(() => p.d.querySelectorAll('#planner-body table.cal .cal-day').length >= 28) && p.d.querySelectorAll('.cal-day.today').length === 1);
  const month = p.d.querySelector('.cal-title').textContent;
  const hoy = p.d.querySelector('.cal-day.today');
  r.ok('hoy tiene su marca de tarea o aviso y descripcion accesible', /\d+ de \w+/.test(hoy.getAttribute('aria-label')), hoy.getAttribute('aria-label'));
  r.ok('el detalle del dia muestra lo agendado hoy', /Hoy/.test(p.byId('planner-body').textContent) && /Estudiar estadística/.test(p.byId('planner-body').textContent), p.byId('planner-body').textContent.slice(0, 120));
  key2(p, 'cal-next').click();
  r.ok('«Siguiente» cambia de mes', await waitFor(() => p.d.querySelector('.cal-title').textContent !== month));
  key2(p, 'cal-today').click();
  r.ok('«Hoy» regresa al mes actual', await waitFor(() => p.d.querySelector('.cal-title').textContent === month));
  const dayWithTask = p.d.querySelector('.cal-day.today');
  dayWithTask.click();
  r.ok('elegir un dia lo marca como seleccionado', await waitFor(() => p.d.querySelector('.cal-day.selected') !== null));
  esc(p); await sleep(60);
  r.ok('Escape cierra el panel y devuelve el control', p.byId('panel-planner').hidden && p.byId('stage').inert === false);
  r.ok('sin errores de JS en el panel', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ================= Resumen del dia al entrar =================
  const iso = (h, m) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), h, m).toISOString();
  const later = new Date(Date.now() + 3 * 3600000);
  const sameDay = key(later) === today;
  p = await openPage({
    reduced: true,
    planner: {
      tasks: [{ title: 'Entregar informe', due: today, done: false }, { title: 'Vieja tarea', due: key(addDays(-3)), done: false }],
      reminders: [{ text: 'Pagar luz', at: new Date(Date.now() - 3600000).toISOString(), fired: false }, ...(sameDay ? [{ text: 'Llamar a Ana', at: later.toISOString(), fired: false }] : [])],
      habits: [{ name: 'Leer', goal: 7, log: [key(addDays(-2)), key(addDays(-1))] }],
    },
  });
  const heard = await waitFor(() => p.spoken.some((t) => /Este es tu resumen de hoy/.test(t)), 6000);
  await sleep(150);
  const reportText = p.spoken.slice(p.spoken.findIndex((t) => /Este es tu resumen de hoy/.test(t))).join(' '); // se dice por trozos
  r.ok('al entrar, JONY da el resumen del dia (primera vez de hoy)', heard, p.spoken.join(' | ').slice(0, 200));
  r.ok('resumen: tareas de hoy y atrasadas', /Tienes 1 tarea para hoy: Entregar informe\./.test(reportText) && /1 tarea atrasada: Vieja tarea\./.test(reportText), reportText);
  r.ok('resumen: recordatorios perdidos mientras estaba cerrado', /Mientras no estaba se pasó un recordatorio: Pagar luz\./.test(reportText), reportText);
  r.ok('resumen: habitos pendientes y racha', /Hábitos pendientes de hoy: Leer\./.test(reportText) && /racha es de 2 días con Leer/.test(reportText), reportText);
  r.ok('resumen: cierra con una frase motivadora', /[.!]$/.test(reportText) && reportText.split('. ').length >= 5, reportText);
  r.ok('el recordatorio perdido NO suena como alarma', p.byId('alarm').hidden === true);
  r.ok('el recordatorio perdido queda como sonado en el servidor', await waitFor(async () => (await p.planner().read()).reminders.find((x) => x.text === 'Pagar luz').fired === true));
  r.ok('queda registrado que ya se dio el resumen de hoy', p.w.localStorage.getItem('jony:last-report') === today);
  p.type('qué tengo hoy');
  r.ok('«qué tengo hoy» repite el resumen cuando lo pides', await waitFor(() => /Este es tu resumen de hoy/.test(p.say())), p.say());
  await p.close();

  // segunda entrada el mismo dia: sin resumen, pero avisa de lo perdido
  p = await openPage({
    reduced: true, preset: { 'last-report': today },
    planner: { tasks: [], reminders: [{ text: 'Pagar luz', at: new Date(Date.now() - 3600000).toISOString(), fired: false }], habits: [] },
  });
  const heard2 = await waitFor(() => p.spoken.some((t) => /Mientras no estaba se pasó un recordatorio: Pagar luz\./.test(t)), 6000);
  r.ok('si ya hubo resumen hoy, solo avisa de lo que se perdio', heard2 && !p.spoken.some((t) => /Este es tu resumen/.test(t)), p.spoken.join(' | ').slice(0, 160));
  await p.close();

  // ================= Alarma: suena, se dice, se pospone y se apaga =================
  p = await openPage({
    reduced: true, preset: { 'last-report': today },
    planner: {
      tasks: [], habits: [],
      reminders: [
        { text: 'Probar alarma', at: new Date(Date.now() + 3500).toISOString(), fired: false },
        { text: 'Segunda alarma', at: new Date(Date.now() + 4000).toISOString(), fired: false },
      ],
    },
  });
  r.ok('la alarma aparece sola a la hora', await waitFor(() => p.byId('alarm').hidden === false, 9000), 'no aparecio');
  r.ok('muestra el texto y cambia el titulo de la pestana', /Recordatorio: (Probar alarma|Segunda alarma)/.test(p.byId('alarm-text').textContent) && /Recordatorio:/.test(p.d.title));
  r.ok('JONY lo dice en voz alta', await waitFor(() => p.spoken.some((t) => /^Recordatorio: (Probar alarma|Segunda alarma)$/.test(t))), p.spoken.join(' | '));
  const first = p.byId('alarm-text').textContent.replace('Recordatorio: ', '');
  await sleep(200);
  data = await p.planner().read();
  r.ok('queda marcado como sonado (no se repite al recargar)', data.reminders.find((x) => x.text === first).fired === true);
  p.type('pospón 15 minutos');
  r.ok('«pospón 15 minutos» crea un aviso nuevo y pasa a la siguiente alarma', await waitFor(async () => {
    const d = await p.planner().read();
    const snoozed = d.reminders.find((x) => x.text === first && !x.fired);
    return snoozed && Math.abs(Date.parse(snoozed.at) - (Date.now() + 15 * 60000)) < 20000;
  }), p.say());
  r.ok('la segunda alarma (que esperaba en cola) aparece', await waitFor(() => /Segunda alarma|Probar alarma/.test(p.byId('alarm-text').textContent) && p.byId('alarm').hidden === false));
  p.type('listo');
  r.ok('«listo» apaga la alarma', await waitFor(() => p.byId('alarm').hidden === true) && !/Recordatorio:/.test(p.d.title));
  p.type('silencio');
  await sleep(100);
  r.ok('fuera de una alarma, «silencio» sigue siendo silenciar a JONY', /silenciados/.test(p.say()), p.say());
  r.ok('sin errores de JS durante las alarmas', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ================= Sin servidor =================
  p = await openPage({ reduced: true, serverUp: false });
  p.type('agrega una tarea comprar pan');
  await sleep(300);
  r.ok('sin servidor: avisa con un mensaje claro y no se rompe', /No se pudo|No pude|servidor|conectar/i.test(p.say()), p.say());
  p.d.getElementById('btn-planner').click();
  await sleep(300);
  r.ok('sin servidor: el panel explica el problema', /No pude cargar tu agenda/.test(p.byId('planner-body').textContent), p.byId('planner-body').textContent.slice(0, 100));
  r.ok('sin servidor: sin errores de JS', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
