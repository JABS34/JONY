'use strict';
// Flujos de voz con microfono y sintesis simulados: "Oye JONY", pausa mientras habla, errores y modo concentracion.
const { openPage, makeReporter, sleep } = require('../helpers/harness');

const r = makeReporter('runtime/voice');

// Termina la frase que JONY esta diciendo y espera a que se reanude la escucha.
async function finishSpeech(p) {
  p.synth.endAll();
  await sleep(450);
}

(async () => {
  // ---------- Flujo principal ----------
  let p = await openPage({ reduced: true });
  const mic = () => p.byId('btn-mic');
  const status = () => p.byId('mic-status').textContent;
  r.ok('microfono apagado al inicio', mic().dataset.state === 'off' && status() === 'Micrófono apagado');
  r.ok('no hay reconocimiento activo al inicio', !p.activeRecognizer());

  mic().click(); await sleep(60);
  r.ok('al activar, JONY avisa con privacidad y se escucha', p.spoken.some((t) => /Micrófono activado/.test(t) && /servicio de voz/.test(t)), JSON.stringify(p.spoken));
  p.synth.start(); await sleep(30);
  r.ok('mientras JONY habla, el reconocimiento se pausa (sin eco)', !p.activeRecognizer() && mic().dataset.state === 'paused', mic().dataset.state);
  p.synth.end(); await sleep(450);
  r.ok('al terminar de hablar, se reanuda y queda atento a la orden', Boolean(p.activeRecognizer()) && mic().dataset.state === 'awake', mic().dataset.state);

  p.activeRecognizer().hear('abre el portafolio'); await sleep(500);
  r.ok('orden sin llamar (ventana abierta) abre el portafolio', !p.byId('panel-portfolio').hidden);
  r.ok('eco marcado como voz', p.byId('user-line').textContent === 'Tú (voz): abre el portafolio', p.byId('user-line').textContent);
  p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(50);
  await finishSpeech(p);

  // la ventana de atencion se consumio: hablar sin llamar se ignora
  const before = p.byId('user-line').textContent;
  p.activeRecognizer().hear('qué buen día hace hoy'); await sleep(100);
  r.ok('conversacion de fondo se ignora', p.byId('user-line').textContent === before && p.byId('panel-diag').hidden);

  p.activeRecognizer().hear('Oye Johnny qué hora es'); await sleep(100);
  r.ok('«Oye Johnny, qué hora es» responde la hora', /^Son las \d{2}:\d{2}/.test(p.say()), p.say());
  await finishSpeech(p);

  p.activeRecognizer().hear('oye jony'); await sleep(100);
  r.ok('«Oye JONY» solo: responde "Dime."', p.say() === 'Dime.', p.say());
  await finishSpeech(p);
  r.ok('queda atento a la orden', mic().dataset.state === 'awake', mic().dataset.state);
  p.activeRecognizer().hear('estado del sistema'); await sleep(300);
  r.ok('la orden posterior se ejecuta', !p.byId('panel-diag').hidden);
  p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(50);
  await finishSpeech(p);

  p.activeRecognizer().hear('oye jony bla bla bla'); await sleep(100);
  r.ok('orden desconocida por voz: avisa', /No te entendí/.test(p.say()), p.say());
  await finishSpeech(p);

  p.activeRecognizer().hear('oye jony ayuda'); await sleep(300);
  const help = p.byId('help-body').textContent;
  r.ok('«ayuda» abre la lista de comandos', !p.byId('panel-help').hidden);
  r.ok('la lista sale del registro (portafolio, concentracion, microfono, privacidad)', /Abrir el portafolio/.test(help) && /modo concentración/i.test(help) && /Apagar el micrófono/.test(help) && /Privacidad de la voz/.test(help));
  p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(50);
  await finishSpeech(p);

  // ---------- Modo concentracion ----------
  p.activeRecognizer().hear('oye jony modo concentración'); await sleep(150);
  r.ok('concentracion por voz: activa', p.d.body.classList.contains('focus') && /activado/.test(p.say()), p.say());
  r.ok('concentracion: JONY responde en voz alta porque lo llamaste', /Modo concentración activado/.test(p.spoken[p.spoken.length - 1]), p.spoken[p.spoken.length - 1]);
  await finishSpeech(p);
  const spokenBefore = p.spoken.length;
  p.d.querySelector('#quick-list button').click(); await sleep(150); // click, no es "llamado"
  r.ok('concentracion: respuestas a clics son solo texto', p.spoken.length === spokenBefore, p.spoken.length + ' vs ' + spokenBefore);
  p.activeRecognizer().hear('oye jony qué hora es'); await sleep(150);
  r.ok('concentracion: si lo llamas por voz, responde hablando', p.spoken.length === spokenBefore + 1, p.spoken.length + ' vs ' + (spokenBefore + 1));
  await finishSpeech(p);
  p.activeRecognizer().hear('oye jony desactiva el modo concentración'); await sleep(150);
  r.ok('concentracion por voz: desactiva', !p.d.body.classList.contains('focus'), p.say());
  r.ok('boton de concentracion refleja el estado', /apagada/.test(p.byId('btn-focus').textContent));
  await finishSpeech(p);

  // ---------- Apagar por voz ----------
  p.activeRecognizer().hear('oye jony deja de escuchar'); await sleep(200);
  r.ok('«deja de escuchar» apaga el microfono', mic().dataset.state === 'off' && !p.activeRecognizer(), mic().dataset.state);
  r.ok('JONY lo confirma', /Micrófono apagado/.test(p.say()), p.say());
  r.ok('sin errores de JS no controlados', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ---------- Permiso denegado ----------
  p = await openPage({ reduced: true });
  p.byId('btn-mic').click(); await sleep(60);
  await finishSpeech(p);
  p.activeRecognizer().fail('not-allowed'); await sleep(150);
  r.ok('permiso denegado: estado de error con instrucciones', p.byId('btn-mic').dataset.state === 'error' && /candado/.test(p.byId('mic-status').textContent), p.byId('mic-status').textContent);
  r.ok('permiso denegado: no reintenta en bucle', !p.activeRecognizer());
  await p.close();

  // ---------- Reinicio automatico tras silencio ----------
  p = await openPage({ reduced: true });
  p.byId('btn-mic').click(); await sleep(60);
  await finishSpeech(p);
  const first = p.activeRecognizer();
  first.fail('no-speech'); await sleep(450);
  r.ok('"no-speech" no apaga: se reinicia solo', Boolean(p.activeRecognizer()) && p.activeRecognizer() !== first && p.byId('btn-mic').dataset.state !== 'error', p.byId('btn-mic').dataset.state);
  await p.close();

  // ---------- Navegador sin reconocimiento de voz ----------
  p = await openPage({ reduced: true, recognition: false });
  r.ok('sin reconocimiento: boton deshabilitado con mensaje', p.byId('btn-mic').disabled && /Chrome o Edge/.test(p.byId('mic-status').textContent));
  p.type('qué hora es'); await sleep(60);
  r.ok('sin reconocimiento: el texto sigue funcionando', /^Son las/.test(p.say()), p.say());
  r.ok('sin reconocimiento: la app arranca igual', p.w.__JONY_READY__ === true && p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ---------- Sin sintesis de voz ----------
  p = await openPage({ reduced: true, speechSupport: false });
  p.byId('btn-mic').click(); await sleep(100);
  r.ok('sin voz de JONY: queda escuchando igual', p.byId('btn-mic').dataset.state === 'awake' && Boolean(p.activeRecognizer()), p.byId('btn-mic').dataset.state);
  p.activeRecognizer().hear('oye jony qué día es'); await sleep(100);
  r.ok('sin voz de JONY: responde por texto', /^Hoy es /.test(p.say()), p.say());
  await p.close();

  // ---------- Micrófono recordado: se reanuda con el primer toque ----------
  p = await openPage({ reduced: true, preset: { mic: '1', 'mic-notice': '1' } });
  r.ok('microfono recordado: espera un gesto para reanudar', !p.activeRecognizer() && /Toca cualquier parte/.test(p.byId('mic-status').textContent));
  p.d.dispatchEvent(new p.w.Event('pointerdown')); p.w.dispatchEvent(new p.w.Event('pointerdown')); await sleep(100);
  r.ok('microfono recordado: se reanuda con el primer toque', Boolean(p.activeRecognizer()) && p.byId('btn-mic').dataset.state === 'wake', p.byId('btn-mic').dataset.state);
  await p.close();

  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
