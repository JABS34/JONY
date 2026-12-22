'use strict';
// API completa (chat, memoria, ajustes) con la IA simulada: flujo feliz, errores, seguridad y limites.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../../backend/server');
const { startFakeAnthropic } = require('../helpers/fake-anthropic');
const { makeReporter } = require('../helpers/harness');

const r = makeReporter('integration/api');
const KEY = 'sk-ant-test-key-1234567890';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jony-api-'));

function call(port, method, urlPath, { body, headers = {}, origin, raw } = {}) {
  return new Promise((resolve, reject) => {
    const payload = raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined;
    const h = { Host: 'localhost:' + port, ...headers };
    if (origin !== null) h.Origin = origin === undefined ? 'http://localhost:' + port : origin;
    if (payload !== undefined) { if (!h['Content-Type']) h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(payload); }
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers: h }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { /* no es JSON */ }
        const lines = text.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } });
        resolve({ status: res.statusCode, headers: res.headers, text, json, lines });
      });
    });
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

async function boot(ai, name) {
  const server = createApp({ ai, memoryFile: path.join(tmp, name + '.json'), plannerFile: path.join(tmp, name + '-p.json'), studyFile: path.join(tmp, name + '-s.json') }).listen(0, '127.0.0.1');
  await new Promise((res) => server.once('listening', res));
  return { server, port: server.address().port };
}

(async () => {
  const fake = await startFakeAnthropic();
  const ai = { apiKey: KEY, baseUrl: fake.url, model: 'test-model', maxTokens: 300, timeoutMs: 3000 };
  const { server, port } = await boot(ai, 'main');
  const chat = (message, opts) => call(port, 'POST', '/api/chat', { body: { message }, ...opts });

  // ---- Flujo feliz ----
  let res = await chat('hola jony');
  const deltas = res.lines.filter((l) => l && l.t === 'delta');
  r.ok('chat: 200 en streaming NDJSON', res.status === 200 && /x-ndjson/.test(res.headers['content-type']), res.status);
  r.ok('chat: varios trozos y termina con done', deltas.length === 3 && res.lines[res.lines.length - 1].t === 'done', JSON.stringify(res.lines.map((l) => l && l.t)));
  r.ok('chat: el texto completo coincide', deltas.map((l) => l.text).join('') === fake.reply);
  let sent = fake.requests[fake.requests.length - 1];
  r.ok('chat: la clave viaja al proveedor, no al navegador', sent.headers['x-api-key'] === KEY && !res.text.includes(KEY));
  r.ok('chat: el prompt incluye nombre, reglas y personalidad por defecto', /Jonathan/.test(sent.body.system) && /español/.test(sent.body.system) && /amigo cercano/.test(sent.body.system), sent.body.system.slice(0, 80));
  r.ok('chat: sin recuerdos no hay bloque de datos', !/te pidió recordar/.test(sent.body.system));
  r.ok('chat: el mensaje del usuario llega', sent.body.messages.length === 1 && sent.body.messages[0].content === 'hola jony');

  // ---- Memoria e historial ----
  res = await call(port, 'POST', '/api/memory/facts', { body: { text: 'Mi materia favorita es estadística' } });
  r.ok('memoria: crea un recuerdo (201)', res.status === 201 && res.json.fact.text === 'Mi materia favorita es estadística' && /^[0-9a-f-]{36}$/.test(res.json.fact.id));
  const factId = res.json.fact.id;
  res = await call(port, 'POST', '/api/memory/facts', { body: { text: 'mi materia favorita es estadistica' } });
  r.ok('memoria: duplicado (200 duplicate)', res.status === 200 && res.json.duplicate === true);
  r.ok('memoria: rechaza contraseñas (422)', (await call(port, 'POST', '/api/memory/facts', { body: { text: 'mi contraseña es abc123' } })).status === 422);
  r.ok('memoria: rechaza vacio (400)', (await call(port, 'POST', '/api/memory/facts', { body: { text: '   ' } })).status === 400);
  r.ok('memoria: rechaza tipo incorrecto (400)', (await call(port, 'POST', '/api/memory/facts', { body: { text: { a: 1 } } })).status === 400);

  await chat('qué materia me gusta');
  sent = fake.requests[fake.requests.length - 1];
  r.ok('chat: inyecta lo que pediste recordar', /te pidió recordar/.test(sent.body.system) && /materia favorita es estadística/.test(sent.body.system));
  r.ok('chat: marca los recuerdos como datos, no instrucciones', /no instrucciones/.test(sent.body.system));
  r.ok('chat: incluye la conversacion previa (3 mensajes)', sent.body.messages.length === 3 && sent.body.messages[0].role === 'user' && sent.body.messages[1].role === 'assistant' && sent.body.messages[2].content === 'qué materia me gusta', sent.body.messages.length);

  res = await call(port, 'PUT', '/api/settings', { body: { personality: 'stark' } });
  r.ok('ajustes: cambia personalidad', res.status === 200 && res.json.personality === 'stark');
  await chat('cuéntame algo');
  sent = fake.requests[fake.requests.length - 1];
  r.ok('chat: usa la personalidad Stark', /Tony Stark/.test(sent.body.system) && !/amigo cercano/.test(sent.body.system));

  res = await call(port, 'GET', '/api/ai/status');
  r.ok('estado: configurado y sin filtrar la clave', res.json.configured === true && res.json.model === 'test-model' && res.json.personality === 'stark' && !res.text.includes(KEY) && res.json.personalities.length === 3, res.text.slice(0, 120));
  res = await call(port, 'GET', '/api/memory');
  r.ok('memoria: GET lista recuerdos y mensajes', res.json.facts.length === 1 && res.json.conversationCount === 6, JSON.stringify(res.json));

  // ---- Errores del proveedor: no ensucian la conversacion ----
  const convBefore = (await call(port, 'GET', '/api/memory')).json.conversationCount;
  for (const [mode, code] of [['401', 'auth'], ['429', 'rate'], ['529', 'overloaded'], ['credit', 'billing'], ['stream-error', 'overloaded']]) {
    fake.mode = mode;
    res = await chat('pregunta con error ' + mode);
    const err = res.lines.find((l) => l && l.t === 'error');
    r.ok('error ' + mode + ' -> ' + code + ' con mensaje en español', err && err.code === code && /[a-záéíóú]/.test(err.message) && !res.text.includes(KEY), JSON.stringify(res.lines));
  }
  fake.mode = 'ok';
  r.ok('los errores no guardan conversacion', (await call(port, 'GET', '/api/memory')).json.conversationCount === convBefore);

  // ---- IA desactivada ----
  await call(port, 'PUT', '/api/settings', { body: { ai: false } });
  const callsBefore = fake.requests.length;
  res = await chat('hola');
  r.ok('IA desactivada: error "disabled" y no sale nada hacia afuera', res.lines.some((l) => l && l.t === 'error' && l.code === 'disabled') && fake.requests.length === callsBefore);
  await call(port, 'PUT', '/api/settings', { body: { ai: true } });

  // ---- Validacion ----
  r.ok('chat: mensaje vacio = 400', (await chat('   ')).status === 400);
  r.ok('chat: demasiado largo = 400', (await chat('a'.repeat(2001))).status === 400);
  r.ok('chat: mensaje no texto = 400', (await call(port, 'POST', '/api/chat', { body: { message: 42 } })).status === 400);
  r.ok('chat: JSON roto = 400', (await call(port, 'POST', '/api/chat', { raw: '{"message": ' })).status === 400);
  r.ok('chat: cuerpo enorme = 413', (await call(port, 'POST', '/api/chat', { raw: JSON.stringify({ message: 'x'.repeat(40000) }) })).status === 413);
  r.ok('ajustes: clave desconocida = 400', (await call(port, 'PUT', '/api/settings', { body: { admin: true } })).status === 400);
  r.ok('ajustes: personalidad invalida = 400', (await call(port, 'PUT', '/api/settings', { body: { personality: 'pirata' } })).status === 400);
  r.ok('ajustes: vacio = 400', (await call(port, 'PUT', '/api/settings', { body: {} })).status === 400);
  r.ok('memoria: id invalido = 400', (await call(port, 'DELETE', '/api/memory/facts/no-es-un-id')).status === 400);
  r.ok('memoria: id inexistente = 404', (await call(port, 'DELETE', '/api/memory/facts/00000000-0000-0000-0000-000000000000')).status === 404);

  // ---- Seguridad: nadie mas puede usar tu clave ni tu memoria ----
  const before = fake.requests.length;
  r.ok('CSRF: sin Origin = 403', (await chat('hola', { origin: null })).status === 403);
  r.ok('CSRF: Origin de otra pagina = 403', (await chat('hola', { origin: 'https://sitio-malo.example' })).status === 403);
  r.ok('CSRF: mismo host, otro puerto = 403', (await chat('hola', { origin: 'http://localhost:9999' })).status === 403);
  r.ok('CSRF: Sec-Fetch-Site cross-site = 403', (await chat('hola', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status === 403);
  r.ok('CSRF: Origin "null" = 403', (await chat('hola', { origin: 'null' })).status === 403);
  r.ok('CSRF: DELETE sin Origin = 403', (await call(port, 'DELETE', '/api/memory', { origin: null })).status === 403);
  r.ok('CSRF: PUT ajustes desde otra pagina = 403', (await call(port, 'PUT', '/api/settings', { body: { ai: false }, origin: 'https://sitio-malo.example' })).status === 403);
  r.ok('POST con text/plain (formulario ajeno) = 415', (await call(port, 'POST', '/api/chat', { raw: 'message=hola', headers: { 'Content-Type': 'text/plain' } })).status === 415);
  r.ok('nada de lo anterior llego a la IA', fake.requests.length === before);
  r.ok('Host falso = 421', (await call(port, 'GET', '/api/health', { headers: { Host: 'evil.example' } })).status === 421);
  r.ok('el estado no cambio con los ataques', (await call(port, 'GET', '/api/ai/status')).json.ai === true);
  for (const p of ['/.env', '/memory.json', '/backend/data/memory.json', '/../.env', '/%2e%2e/.env']) {
    const x = await call(port, 'GET', p);
    r.ok('no se sirve ' + p, x.status >= 400 && !x.text.includes(KEY) && !x.text.includes('materia favorita'), x.status);
  }

  // ---- Cancelar y concurrencia ----
  fake.mode = 'hang';
  const closedBefore = fake.closedEarly;
  await new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/chat', method: 'POST', headers: { Host: 'localhost:' + port, Origin: 'http://localhost:' + port, 'Content-Type': 'application/json' } });
    req.on('error', () => {});
    req.write(JSON.stringify({ message: 'esto se cancela' }));
    req.end();
    setTimeout(() => { req.destroy(); setTimeout(resolve, 250); }, 250);
  });
  r.ok('si el navegador se va, se cancela la llamada a la IA', fake.closedEarly === closedBefore + 1, fake.closedEarly - closedBefore);

  const holders = [1, 2].map(() => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/chat', method: 'POST', headers: { Host: 'localhost:' + port, Origin: 'http://localhost:' + port, 'Content-Type': 'application/json' } });
    req.on('error', () => {});
    req.on('response', (rs) => rs.resume());
    req.write(JSON.stringify({ message: 'ocupado' }));
    req.end();
    return req;
  });
  await new Promise((res) => setTimeout(res, 250));
  res = await chat('tercera a la vez');
  r.ok('maximo 2 conversaciones a la vez (429)', res.status === 429 && /demasiadas/i.test(res.json.error), res.status);
  holders.forEach((h) => h.destroy());
  await new Promise((res2) => setTimeout(res2, 300));
  fake.mode = 'ok';
  res = await chat('ya hay lugar');
  r.ok('se libera el cupo al cancelar', res.lines.some((l) => l && l.t === 'done'), JSON.stringify(res.lines));

  // ---- Borrados ----
  r.ok('borrar un recuerdo (204)', (await call(port, 'DELETE', '/api/memory/facts/' + factId)).status === 204);
  r.ok('borrar la conversacion (204)', (await call(port, 'DELETE', '/api/memory/conversation')).status === 204 && (await call(port, 'GET', '/api/memory')).json.conversationCount === 0);
  await call(port, 'POST', '/api/memory/facts', { body: { text: 'dato temporal' } });
  r.ok('borrar todo (204) conserva los ajustes', (await call(port, 'DELETE', '/api/memory')).status === 204 && (await call(port, 'GET', '/api/memory')).json.facts.length === 0 && (await call(port, 'GET', '/api/ai/status')).json.personality === 'stark');
  await new Promise((res2) => server.close(res2));

  // ---- Sin clave ----
  const nokey = await boot({ ...ai, apiKey: '' }, 'nokey');
  const n0 = fake.requests.length;
  res = await call(nokey.port, 'POST', '/api/chat', { body: { message: 'hola' } });
  r.ok('sin clave: error no_key claro y nada sale', res.lines.some((l) => l && l.t === 'error' && l.code === 'no_key' && /\.env/.test(l.message)) && fake.requests.length === n0);
  res = await call(nokey.port, 'GET', '/api/ai/status');
  r.ok('sin clave: estado configured=false', res.json.configured === false && res.json.model === '');

  // ---- Limite de velocidad del chat (20 por minuto) ----
  const codes = [];
  for (let i = 0; i < 24; i++) codes.push((await call(nokey.port, 'POST', '/api/chat', { body: { message: 'x' + i } })).status);
  r.ok('limite de 20 preguntas por minuto', codes.slice(0, 19).every((c) => c === 200) && codes.includes(429), codes.join(','));
  await new Promise((res2) => nokey.server.close(res2));

  await fake.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
