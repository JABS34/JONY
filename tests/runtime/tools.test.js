'use strict';
// Herramientas en la pagina completa: cuentas, conversor, pomodoro, respaldo por voz, presentacion y gestos.
const { openPage, makeReporter, sleep, waitFor } = require('../helpers/harness');

const r = makeReporter('runtime/tools');
const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();

(async () => {
  let p = await openPage({ preset: { 'last-report': today } });
  let saved = [];
  p.w.URL.createObjectURL = (b) => { saved.push(b); return 'blob:x'; }; p.w.URL.revokeObjectURL = () => {}; p.w.HTMLAnchorElement.prototype.click = () => {};
  const key = (k) => p.d.querySelector('[data-key="' + k + '"]');
  const click = async (k) => { await waitFor(() => key(k)); key(k).click(); await sleep(60); };
  const write = (k, v, ev = 'input') => { key(k).value = v; key(k).dispatchEvent(new p.w.Event(ev, { bubbles: true })); };
  const say = (re, ms = 3000) => waitFor(() => re.test(p.say()), ms);
  const press = (k) => p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  const cmd = async (t, re) => { p.type(t); r.ok('«' + t + '»', await say(re), p.say()); };

  // ---- Cuentas y conversiones escritas ----
  await cmd('cuánto es 15 por ciento de 80', /15% × 80 = 12$/);
  await cmd('eso por 2', /= 24$/);
  await cmd('10 entre 0', /./);
  await cmd('cuánto es 10 entre 0', /No se puede dividir entre cero/);
  await cmd('convierte 5 millas a kilómetros', /5 millas = 8,04672 kilómetros/);
  await cmd('255 a binario', /255 en decimal = 11111111 en binario/);
  await cmd('5 kilos a metros', /miden cosas distintas/);
  await cmd('combinaciones de 10 en 3', /120 combinaciones/);
  press('Escape');

  // ---- Calculadora ----
  p.byId('btn-tools').click();
  await waitFor(() => p.byId('tools-tab-calc')); p.byId('tools-tab-calc').click();
  await waitFor(() => key('calc-input'));
  write('calc-input', '(2+3)*4');
  key('calc-input').form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  r.ok('calculadora en pantalla', await waitFor(() => key('calc-input').value === '20') && /\(2\+3\)×4 = 20/.test(p.byId('tools-body').textContent), p.byId('tools-body').textContent.slice(0, 200));
  await click('calc-clear');
  [...p.d.querySelectorAll('.keypad button')].filter((b) => ['√', '9'].includes(b.textContent)).sort((a) => (a.textContent === '√' ? -1 : 1)).forEach((b) => b.click());
  r.ok('las teclas escriben', key('calc-input').value === 'sqrt(9', key('calc-input').value);
  await click('calc-go');
  key('calc-input').form.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
  r.ok('parentesis sin cerrar: aviso', await waitFor(() => /Falta cerrar/.test(p.byId('tools-body').textContent)));

  // ---- Conversor ----
  p.byId('tools-tab-convert').click(); await waitFor(() => key('conv-group'));
  write('conv-group', 'temperatura', 'change'); await sleep(60);
  write('conv-value', '-300');
  r.ok('conversor en pantalla: cero absoluto', /cero absoluto/.test(p.byId('tools-body').textContent));
  write('conv-value', '100');
  r.ok('conversor en pantalla', /100 grados Celsius = 212 grados Fahrenheit/.test(p.byId('tools-body').textContent), p.byId('tools-body').textContent);
  press('Escape');

  // ---- Pomodoro ----
  await cmd('pomodoro de 40 minutos con descanso de 10', /40 minutos de concentración/);
  r.ok('contador en la portada', !p.byId('stat-pomodoro-row').hidden && /Concentración 40:00|Concentración 39:5/.test(p.byId('stat-pomodoro').textContent), p.byId('stat-pomodoro').textContent);
  await cmd('cuánto falta', /quedan 40 minutos/);
  await cmd('pausa el pomodoro', /en pausa/);
  await cmd('salta el bloque', /Descansa 10 minutos/);
  const saved1 = JSON.parse(p.w.localStorage.getItem('jony:pomodoro'));
  r.ok('se guarda en el navegador', saved1.phase === 'short' && saved1.status === 'running');
  await cmd('termina el pomodoro', /Pomodoro terminado/);
  await cmd('pomodoro de 500 minutos', /entre 1 y 180/);

  // ---- Respaldo ----
  await p.planner().addTask({ title: 'Original' });
  await cmd('haz un respaldo', /Respaldo guardado: 1 tarea/);
  await p.planner().addTask({ title: 'Extra' });
  await cmd('restaura el último respaldo', /¿Confirmas\?/);
  r.ok('nada cambia antes de confirmar', (await p.planner().read()).tasks.length === 2);
  await cmd('no', /no cambié nada/);
  await cmd('sí, restaura', /./);
  r.ok('confirmar sin nada pendiente no restaura', (await p.planner().read()).tasks.length === 2);
  await cmd('restaura el último respaldo', /¿Confirmas\?/);
  await cmd('sí, restaura', /recuperé 1 tarea/);
  r.ok('la agenda vuelve', (await p.planner().read()).tasks.map((t) => t.title).join() === 'Original');
  r.ok('la lista muestra la copia automatica', await waitFor(() => /copia automática/.test(p.byId('tools-body').textContent)));
  p.d.querySelector('[data-key^="bk-d-"]').click();
  r.ok('descarga el respaldo', await waitFor(() => saved.length === 1) && saved[0].type === 'application/json');
  const input = p.d.querySelector('#backup-file');
  Object.defineProperty(input, 'files', { value: [{ size: 5, text: async () => '{"a":1}' }] });
  input.dispatchEvent(new p.w.Event('change'));
  r.ok('archivo ajeno: aviso', await say(/no es un respaldo de JONY/), p.say());
  press('Escape');

  // ---- Presentacion ----
  await cmd('modo presentación', /No hay nada que presentar/);
  p.type('abre mi borrador'); await waitFor(() => key('doc-text'));
  write('doc-title', 'Redes'); write('doc-text', '# Capa física\n- Cables <b>x</b>\n# Capa de red\nEl router.');
  press('Escape');
  await cmd('modo presentación', /3 diapositivas/);
  const slide = () => p.byId('present-slide').textContent;
  r.ok('empieza en la portada', !p.byId('present').hidden && slide() === 'Redes' && p.byId('present-count').textContent === '1 de 3' && p.byId('stage').inert);
  press('ArrowRight');
  r.ok('flecha derecha avanza y no crea HTML', /Capa físicaCables <b>x<\/b>/.test(slide()) && !p.d.querySelector('#present-slide b'));
  p.byId('present-next').click(); p.byId('present-next').click();
  r.ok('no pasa del final', p.byId('present-count').textContent === '3 de 3' && p.byId('present-next').disabled);
  press('Escape');
  r.ok('Escape la cierra', p.byId('present').hidden && !p.byId('stage').inert && /Duró/.test(p.say()), p.say());

  // Por voz, sin repetir «Oye JONY»
  p.byId('btn-mic').click(); await sleep(50);
  const hear = async (t) => { p.synth.endAll(); await sleep(450); await waitFor(() => p.activeRecognizer()); p.activeRecognizer().hear(t); await sleep(80); };
  await hear('oye jony presenta mi portafolio');
  r.ok('presenta el portafolio por voz', await waitFor(() => !p.byId('present').hidden) && /Jonathan/.test(slide()), slide());
  await hear('siguiente');
  r.ok('«siguiente» pasa la diapositiva', /Habilidades/.test(slide()), slide());
  await hear('como les decía este es el siguiente paso del proyecto');
  r.ok('lo que dices al publico se ignora', /Habilidades/.test(slide()));
  await hear('diapositiva uno');
  r.ok('«diapositiva uno» salta', p.byId('present-count').textContent.startsWith('1 de'), p.byId('present-count').textContent);
  await hear('termina la presentación');
  r.ok('termina por voz', p.byId('present').hidden);
  p.byId('btn-mic').click();

  // ---- Gestos: permiso negado ----
  p.w.navigator.mediaDevices = { getUserMedia: () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })) };
  await cmd('activa los gestos', /No tengo permiso para usar la cámara/);
  r.ok('sin camara no queda encendido', p.byId('stat-camera-row').hidden);
  r.ok('sin errores en la pagina', p.errors.length === 0, p.errors.join());
  await p.close();

  // ---- Pomodoro que termino con JONY cerrado, y fin de fase en vivo ----
  p = await openPage({ preset: { 'last-report': today, pomodoro: JSON.stringify({ status: 'running', phase: 'work', round: 1, done: 0, endsAt: Date.now() - 1000, left: 0, settings: {} }) } });
  r.ok('avisa que termino mientras estaba cerrado', await waitFor(() => /pausa/.test(p.byId('stat-pomodoro').textContent)) && /Descanso corto/.test(p.byId('stat-pomodoro').textContent), p.byId('stat-pomodoro').textContent);
  await p.close();
  p = await openPage({ preset: { 'last-report': today, focus: '1', pomodoro: JSON.stringify({ status: 'running', phase: 'work', round: 1, done: 0, endsAt: Date.now() + 5000, left: 0, settings: {} }) } });
  r.ok('al acabar el bloque avisa en voz alta, aun en concentracion', await waitFor(() => /Descansa 5 minutos/.test(p.say()), 7000) && p.spoken.some((t) => /Buen trabajo/.test(t)), p.say());
  await p.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
