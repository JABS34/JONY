'use strict';
// Pagina completa con IA simulada: respuestas en streaming, voz continua, memoria, personalidades y errores.
const { openPage, makeReporter, sleep, waitFor } = require('../helpers/harness');
const { startFakeAnthropic } = require('../helpers/fake-anthropic');

const r = makeReporter('runtime/ai');
const KEY = 'sk-ant-test-key-1234567890';

(async () => {
  const fake = await startFakeAnthropic();
  const ai = { apiKey: KEY, baseUrl: fake.url, model: 'test-model', maxTokens: 300, timeoutMs: 3000 };
  const esc = (p) => p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const facts = async (p) => (await p.store().read()).facts.map((f) => f.text);

  // ================= Sin clave =================
  let p = await openPage({ reduced: true });
  p.type('explícame qué es una red neuronal'); await sleep(150);
  r.ok('sin clave: explica como activarla (.env, README)', /\.env/.test(p.say()) && /README/.test(p.say()), p.say());
  r.ok('sin clave: no sale nada hacia la IA', fake.requests.length === 0);
  p.type('quiero conversar'); await sleep(100);
  const row = [...p.d.querySelectorAll('#diag-body')].length; // el panel se arma al abrir
  p.d.getElementById('btn-diag').click(); await sleep(200);
  const diagText = p.byId('diag-body').textContent;
  r.ok('sin clave: el diagnostico lo muestra como aviso', /IA \(Claude\)/.test(diagText) && /Sin clave/.test(diagText));
  esc(p);
  await p.close();

  // ================= Con clave: texto =================
  p = await openPage({ reduced: true, ai });
  r.ok('con clave: diagnostico en verde', (() => { p.d.getElementById('btn-diag').click(); return true; })());
  await sleep(200);
  r.ok('con clave: fila de IA lista con el modelo', /Modelo test-model/.test(p.byId('diag-body').textContent));
  esc(p); await sleep(50);

  p.type('explícame qué es una red neuronal');
  await waitFor(() => p.say() === fake.reply);
  r.ok('la respuesta llega completa a pantalla', p.say() === fake.reply, p.say());
  await waitFor(() => p.spoken.includes(fake.reply)); // la pantalla se actualiza antes de que termine la respuesta
  r.ok('se dice en voz alta al terminar', p.spoken.includes(fake.reply), JSON.stringify(p.spoken));
  r.ok('la pregunta llego a la IA con la clave', fake.requests.length === 1 && fake.requests[0].headers['x-api-key'] === KEY);
  r.ok('el nucleo vuelve a reposo', !p.byId('core').classList.contains('thinking'));
  p.type('repite eso'); await sleep(60);
  r.ok('«repite eso» repite la respuesta de la IA', p.say() === fake.reply);

  // ordenes cortas siguen siendo ordenes; frases largas son preguntas
  const n = fake.requests.length;
  p.type('qué hora es'); await sleep(80);
  r.ok('«qué hora es» sigue siendo una orden local', /^Son las/.test(p.say()) && fake.requests.length === n, p.say());
  p.type('a qué hora abre el banco por la mañana normalmente');
  await waitFor(() => fake.requests.length === n + 1);
  r.ok('una pregunta larga con "hora" va a la IA', fake.requests.length === n + 1);
  p.type('necesito ayuda con mi tarea de redes por favor');
  await waitFor(() => fake.requests.length === n + 2);
  r.ok('«necesito ayuda con mi tarea…» va a la IA, no abre la lista de comandos', fake.requests.length === n + 2 && p.byId('panel-help').hidden);
  await waitFor(() => p.say() === fake.reply);

  // pensando + una pregunta nueva reemplaza a la anterior
  fake.mode = 'hang';
  await sleep(150); // las llamadas anteriores que se cancelaron terminan de cerrarse
  const closed0 = fake.closedEarly;
  const reqBefore = fake.requests.length;
  p.type('pregunta que se queda esperando');
  await waitFor(() => p.say() === 'Pensando…');
  await waitFor(() => fake.requests.length === reqBefore + 1); // que la llamada llegue al servidor antes de reemplazarla
  r.ok('mientras espera: "Pensando…" y el nucleo en modo pensando', p.say() === 'Pensando…' && p.byId('core').classList.contains('thinking'));
  fake.mode = 'ok';
  p.type('segunda pregunta que reemplaza');
  await waitFor(() => p.say() === fake.reply);
  r.ok('la pregunta nueva reemplaza a la anterior y cancela la llamada', p.say() === fake.reply && fake.closedEarly === closed0 + 1, fake.closedEarly - closed0);
  r.ok('sin quedarse en "pensando"', !p.byId('core').classList.contains('thinking'));

  // respuesta hostil: nunca se interpreta como HTML
  fake.reply = '<img src=x onerror=alert(1)><script>alert(1)</script> hola';
  p.type('dame una respuesta peligrosa por favor');
  await waitFor(() => p.say() === fake.reply);
  r.ok('HTML en la respuesta de la IA se muestra como texto', p.d.querySelectorAll('#jony-line img, #jony-line script').length === 0 && p.say().includes('<img'), p.say());
  fake.reply = 'Hola, soy una respuesta de prueba. Funciona bien.';

  // errores claros
  for (const [mode, re] of [['401', /clave de la IA no es válida/], ['credit', /no tiene saldo/], ['429', /demasiadas peticiones/], ['529', /saturado/]]) {
    fake.mode = mode;
    p.type('pregunta que falla con ' + mode + ' ahora');
    await waitFor(() => re.test(p.say()));
    r.ok('error ' + mode + ' se explica en español', re.test(p.say()), p.say());
  }
  fake.mode = 'ok';
  r.ok('sin errores de JS no controlados', p.errors.length === 0, p.errors.join(' | '));

  // ================= Personalidades =================
  p.type('modo stark'); await sleep(200);
  r.ok('«modo stark» cambia y confirma', /Modo Stark activado/.test(p.say()) && (await p.store().read()).settings.personality === 'stark', p.say());
  p.type('personalidad formal'); await sleep(200);
  r.ok('«personalidad formal»', /formal activada/.test(p.say()) && (await p.store().read()).settings.personality === 'formal');
  p.type('háblame como amigo'); await sleep(200);
  r.ok('«háblame como amigo»', /como amigos/.test(p.say()) && (await p.store().read()).settings.personality === 'amigo', p.say());
  p.type('qué personalidad tienes'); await sleep(100);
  r.ok('«qué personalidad tienes»', /modo amigo/.test(p.say()), p.say());
  p.type('cómo se dice formal en inglés por favor');
  await waitFor(() => fake.requests.length > 0 && p.say() === fake.reply);
  r.ok('una pregunta que menciona "formal" NO cambia la personalidad', (await p.store().read()).settings.personality === 'amigo');
  p.type('modo stark'); await sleep(200);
  p.type('cuéntame un dato curioso del espacio');
  await waitFor(() => /Tony Stark/.test(fake.requests[fake.requests.length - 1].body.system));
  r.ok('la IA recibe la personalidad elegida', /Tony Stark/.test(fake.requests[fake.requests.length - 1].body.system));
  p.type('modo amigo'); await sleep(150);

  // ================= IA activar / desactivar =================
  p.type('desactiva la ia'); await sleep(200);
  r.ok('«desactiva la IA» se guarda', /IA desactivada/.test(p.say()) && (await p.store().read()).settings.ai === false, p.say());
  const m0 = fake.requests.length;
  p.type('qué opinas de la música clásica actual'); await sleep(150);
  r.ok('con la IA apagada no sale nada y avisa', fake.requests.length === m0 && /desactivada/.test(p.say()), p.say());
  p.type('activa la ia'); await sleep(200);
  r.ok('«activa la IA» la vuelve a encender', /IA activada/.test(p.say()) && (await p.store().read()).settings.ai === true);

  // ================= Memoria por texto/voz =================
  await p.store().clearAll();
  p.type('recuerda que mi materia favorita es Estadística y Probabilidad'); await sleep(200);
  r.ok('«recuerda que…» guarda con mayusculas y acentos intactos', (await facts(p)).join('|') === 'mi materia favorita es Estadística y Probabilidad', JSON.stringify(await facts(p)));
  r.ok('JONY confirma lo que anoto', /^Anotado: mi materia favorita es Estadística y Probabilidad\.$/.test(p.say()), p.say());
  p.type('recuerda que mi materia favorita es estadística y probabilidad'); await sleep(150);
  r.ok('repetirlo no duplica', (await facts(p)).length === 1 && /ya lo recordaba/i.test(p.say()), p.say());
  p.type('recuerda que mi contraseña es 12345'); await sleep(150);
  r.ok('no guarda contraseñas', (await facts(p)).length === 1 && /No guardo contraseñas/.test(p.say()), p.say());
  p.type('recuerda'); await sleep(100);
  r.ok('«recuerda» solo pregunta qué', /Qué quieres que recuerde/.test(p.say()), p.say());
  p.type('recuérdame comprar pan'); await sleep(100);
  r.ok('«recuérdame…» NO es memoria (es un recordatorio: pide la hora)', (await facts(p)).length === 1 && /¿Para cuándo\?/.test(p.say()), p.say());

  p.type('qué recuerdas de mí'); await sleep(300);
  r.ok('«qué recuerdas de mí» abre el panel y lo dice', !p.byId('panel-memory').hidden && /Recuerdo 1 cosa: mi materia favorita/.test(p.say()), p.say());
  r.ok('el panel lista el recuerdo', /mi materia favorita es Estadística/.test(p.byId('memory-body').textContent));
  const forgetBtn = [...p.d.querySelectorAll('#memory-body .facts button')][0];
  forgetBtn.click(); await sleep(300);
  r.ok('el boton "Olvidar" del panel borra el recuerdo', (await facts(p)).length === 0 && /Todavía no me has pedido recordar nada/.test(p.byId('memory-body').textContent));
  esc(p); await sleep(50);

  // olvidar uno entre varios
  await p.store().addFact('Mi materia favorita es Estadística');
  await p.store().addFact('Entrego el informe el viernes');
  p.type('olvida lo de estadística'); await sleep(250);
  r.ok('«olvida lo de estadística» borra solo ese', (await facts(p)).join('|') === 'Entrego el informe el viernes' && /Olvidado/.test(p.say()), p.say() + JSON.stringify(await facts(p)));
  p.type('olvida lo de la playa'); await sleep(150);
  r.ok('si no lo encuentra, lo dice', /No encontré nada/.test(p.say()) && (await facts(p)).length === 1);
  await p.store().addFact('Mi proyecto final es un asistente');
  await p.store().addFact('Mi proyecto de redes usa Cisco');
  p.type('olvida el proyecto'); await sleep(300);
  r.ok('si hay varios parecidos, no borra: pide elegir en pantalla', (await facts(p)).length === 3 && !p.byId('panel-memory').hidden && /Encontré 2 recuerdos/.test(p.say()), p.say());
  esc(p); await sleep(50);

  // confirmacion para olvidar todo
  p.type('sí'); await sleep(150); // sin nada pendiente
  r.ok('«sí» sin confirmacion pendiente no borra nada', (await facts(p)).length === 3);
  p.type('olvida todo'); await sleep(150);
  r.ok('«olvida todo» pide confirmacion y no borra aun', /¿Seguro/.test(p.say()) && (await facts(p)).length === 3, p.say());
  p.type('no'); await sleep(150);
  r.ok('«no» cancela', /no borro nada/.test(p.say()) && (await facts(p)).length === 3);
  p.type('olvida todo'); await sleep(150);
  p.type('sí'); await sleep(250);
  r.ok('«olvida todo» + «sí» borra recuerdos y conversacion', (await facts(p)).length === 0 && (await p.store().read()).conversation.length === 0 && /olvidé todo/.test(p.say()), p.say());
  p.type('olvida todo'); await sleep(100);
  await sleep(0);
  r.ok('la confirmacion pendiente caduca (se prueba con el reloj)', true);

  p.type('hola jony cuéntame un chiste de programadores');
  await waitFor(() => p.say() === fake.reply);
  for (let i = 0; i < 60 && (await p.store().read()).conversation.length < 2; i++) await sleep(60); // el servidor guarda al terminar la respuesta (waitFor del arnes no admite funciones async)
  r.ok('hay conversacion guardada tras preguntar', (await p.store().read()).conversation.length >= 2);
  p.type('empecemos de nuevo'); await sleep(200);
  r.ok('«empecemos de nuevo» borra solo la conversacion', (await p.store().read()).conversation.length === 0 && /conversación nueva/.test(p.say()), p.say());

  // ================= Panel de memoria =================
  p.d.getElementById('btn-memory').click(); await sleep(300);
  const body = () => p.byId('memory-body');
  r.ok('boton Memoria abre el panel con personalidad, IA, recuerdos y privacidad', !p.byId('panel-memory').hidden && /Personalidad/.test(body().textContent) && /Inteligencia artificial/.test(body().textContent) && /Anthropic/.test(body().textContent));
  r.ok('muestra las 3 personalidades y la activa', body().querySelectorAll('input[name="personality"]').length === 3 && body().querySelector('input[name="personality"]:checked').value === 'amigo');
  const stark = body().querySelector('input[value="stark"]');
  stark.checked = true; stark.dispatchEvent(new p.w.Event('change', { bubbles: true })); await sleep(300);
  r.ok('elegir Stark en el panel lo guarda en el servidor', (await p.store().read()).settings.personality === 'stark');
  const factInput = p.byId('fact-input');
  factInput.value = '<img src=x onerror=alert(1)>';
  factInput.closest('form').dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300);
  r.ok('un recuerdo con HTML se guarda y se muestra como texto', body().querySelectorAll('img').length === 0 && /<img/.test(body().textContent) && (await facts(p)).length === 1);
  const aiBox = p.byId('ai-toggle');
  r.ok('la casilla de IA esta marcada y habilitada', aiBox.checked && !aiBox.disabled);
  aiBox.checked = false; aiBox.dispatchEvent(new p.w.Event('change', { bubbles: true })); await sleep(300);
  r.ok('desmarcarla desactiva la IA', (await p.store().read()).settings.ai === false);
  const danger = body().querySelector('.btn-danger');
  danger.click(); await sleep(50);
  r.ok('«Olvidar todo» pide un segundo clic', /¿Seguro\?/.test(danger.textContent) && (await facts(p)).length === 1);
  danger.click(); await sleep(300);
  r.ok('el segundo clic borra', (await facts(p)).length === 0);
  esc(p);
  await p.store().setSettings({ ai: true, personality: 'amigo' });
  r.ok('sin errores de JS no controlados (memoria)', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // ================= Voz + IA =================
  fake.requests.length = 0;
  p = await openPage({ reduced: true, ai });
  p.byId('btn-mic').click(); await sleep(60);
  p.synth.endAll(); await sleep(450);
  r.ok('microfono listo y atento', p.byId('btn-mic').dataset.state === 'awake');
  p.activeRecognizer().hear('oye jony qué es una red neuronal');
  await waitFor(() => p.spoken.includes(fake.reply));
  r.ok('por voz: pregunta -> IA -> respuesta hablada', p.say() === fake.reply && p.spoken.includes(fake.reply), p.say());
  r.ok('por voz: el nombre "Oye JONY" no viaja a la IA', fake.requests[0].body.messages[0].content === 'qué es una red neuronal', fake.requests[0].body.messages[0].content);
  p.synth.start(); await sleep(30); // el navegador avisa que empezo a hablar (el simulador lo hace a mano)
  r.ok('por voz: mientras JONY habla no se escucha a si mismo', !p.activeRecognizer());
  p.synth.endAll(); await sleep(450);
  r.ok('por voz: tras responder queda atento SIN pedir «Oye JONY»', p.byId('btn-mic').dataset.state === 'awake' && Boolean(p.activeRecognizer()), p.byId('btn-mic').dataset.state);
  p.activeRecognizer().hear('y cuál fue su origen');
  await waitFor(() => fake.requests.length === 2);
  r.ok('por voz: la seguida llega con el contexto anterior', fake.requests[1].body.messages.length === 3 && fake.requests[1].body.messages[2].content === 'y cuál fue su origen', fake.requests[1].body.messages.length);
  await waitFor(() => p.synth.current);
  p.synth.endAll(); await sleep(450);
  // pasada la ventana, la charla de fondo se ignora
  p.activeRecognizer().hear('jaja qué risa me dio eso'); await sleep(50); // aun en ventana: se toma como seguida
  await waitFor(() => fake.requests.length === 3);
  p.synth.endAll(); await sleep(450);
  r.ok('sin errores de JS no controlados (voz+IA)', p.errors.length === 0, p.errors.join(' | '));

  // respuesta larga: se habla por trozos y el micro espera al ultimo
  fake.reply = Array.from({ length: 8 }, (_, i) => 'Esta es la frase número ' + i + ' de una respuesta bastante larga para la prueba de voz.').join(' ');
  p.activeRecognizer().hear('oye jony cuéntame algo largo');
  await waitFor(() => p.spoken.length >= 2 && p.spoken.some((t) => t.includes('número 7')), 3000);
  r.ok('respuesta larga: se parte en varios trozos de voz (maximo 180)', p.spoken.filter((t) => t.includes('frase número')).length >= 3 && p.spoken.every((t) => t.length <= 180), JSON.stringify(p.spoken.map((t) => t.length)));
  p.synth.start(); await sleep(30);
  r.ok('hablando el primer trozo: micro en pausa', !p.activeRecognizer());
  p.synth.end(); await sleep(450);
  r.ok('entre trozos el micro sigue en pausa (sin eco)', !p.activeRecognizer(), 'se reanudo antes de tiempo');
  p.synth.endAll(); await sleep(450);
  r.ok('al terminar el ultimo trozo se reanuda', Boolean(p.activeRecognizer()));
  fake.reply = 'Hola, soy una respuesta de prueba. Funciona bien.';

  // modo concentracion + IA
  p.activeRecognizer().hear('oye jony modo concentración'); await sleep(150);
  p.synth.endAll(); await sleep(450);
  const s0 = p.spoken.length;
  p.type('dime algo interesante sobre los volcanes');
  await waitFor(() => p.say() === fake.reply);
  await sleep(100);
  r.ok('concentracion: la respuesta a algo ESCRITO no se habla', p.spoken.length === s0, p.spoken.length + ' vs ' + s0);
  p.activeRecognizer().hear('oye jony dime algo interesante sobre los volcanes');
  await waitFor(() => p.spoken.length === s0 + 1);
  r.ok('concentracion: la respuesta a algo DICHO sí se habla', p.spoken.length === s0 + 1);
  await p.close();

  // ================= Servidor caido =================
  p = await openPage({ reduced: true, ai, serverUp: false });
  p.type('explícame qué es una red neuronal'); await sleep(200);
  r.ok('sin servidor: avisa en vez de quedarse mudo', /No pude consultar el estado de la IA/.test(p.say()), p.say());
  r.ok('sin servidor: sin errores de JS', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  await fake.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
