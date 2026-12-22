'use strict';
// Cliente de Anthropic (streaming) contra un servidor falso: respuestas, errores, cancelacion y tiempo maximo.
const { createSseParser, streamChat } = require('../../backend/ai/anthropic');
const { startFakeAnthropic } = require('../helpers/fake-anthropic');
const { makeReporter } = require('../helpers/harness');

const r = makeReporter('ai/anthropic.js');

(async () => {
  // --- Lector SSE ---
  const events = [];
  const p = createSseParser((e) => events.push(e));
  const stream = 'event: a\ndata: {"x":1}\n\n: comentario\nevent: b\r\ndata: uno\r\ndata: dos\r\n\r\ndata: sin-evento\n\n';
  for (let i = 0; i < stream.length; i += 3) p.push(stream.slice(i, i + 3)); // en trozos de 3 caracteres
  p.end();
  r.ok('SSE: trozos partidos en cualquier punto', events.length === 3 && events[0].event === 'a' && events[0].data === '{"x":1}', JSON.stringify(events));
  r.ok('SSE: varias lineas data y CRLF', events[1].event === 'b' && events[1].data === 'uno\ndos', JSON.stringify(events[1]));
  r.ok('SSE: evento por defecto', events[2].event === 'message' && events[2].data === 'sin-evento');
  const e2 = []; const p2 = createSseParser((e) => e2.push(e)); p2.push('data: final sin salto'); p2.end();
  r.ok('SSE: ultimo evento sin linea en blanco', e2.length === 1 && e2[0].data === 'final sin salto');

  // --- Cliente ---
  const fake = await startFakeAnthropic();
  const base = { apiKey: 'sk-ant-test-key-1234567890', baseUrl: fake.url, model: 'm', system: 'sys', messages: [{ role: 'user', content: 'hola' }], maxTokens: 100, timeoutMs: 2000 };

  const chunks = [];
  const ok = await streamChat({ ...base, onText: (t) => chunks.push(t) });
  r.ok('respuesta completa', ok.text === fake.reply && ok.stopReason === 'end_turn', ok.text);
  r.ok('llega en varios trozos', chunks.length === 3 && chunks.join('') === fake.reply, chunks.length);
  const sent = fake.requests[0];
  r.ok('envia clave y version por cabeceras', sent.headers['x-api-key'] === base.apiKey && sent.headers['anthropic-version'] === '2023-06-01');
  r.ok('pide streaming con modelo, system y mensajes', sent.body.stream === true && sent.body.model === 'm' && sent.body.system === 'sys' && sent.body.messages[0].content === 'hola' && sent.body.max_tokens === 100);

  const expectCode = async (mode, code, extra = {}) => {
    fake.mode = mode;
    let got = '';
    try { await streamChat({ ...base, ...extra }); } catch (e) { got = e.code + (e.publicMessage ? '' : '!'); }
    r.ok('modo ' + mode + ' -> ' + code, got === code, got);
  };
  await expectCode('401', 'auth');
  await expectCode('404', 'model');
  await expectCode('429', 'rate');
  await expectCode('529', 'overloaded');
  await expectCode('500', 'overloaded');
  await expectCode('credit', 'billing');
  await expectCode('bad', 'bad_request');
  await expectCode('empty', 'empty');
  await expectCode('stream-error', 'overloaded');
  await expectCode('hang', 'timeout', { timeoutMs: 300 });

  // la clave nunca aparece en los mensajes de error
  fake.mode = '401';
  try { await streamChat(base); } catch (e) { r.ok('el error no filtra la clave', !JSON.stringify(e.publicMessage).includes(base.apiKey) && !e.message.includes(base.apiKey)); }

  // red caida
  let net = '';
  try { await streamChat({ ...base, baseUrl: 'http://127.0.0.1:1' }); } catch (e) { net = e.code; }
  r.ok('servidor inaccesible -> network', net === 'network', net);

  // cancelacion
  fake.mode = 'hang';
  const ctl = new AbortController();
  const before = fake.closedEarly;
  const pending = streamChat({ ...base, timeoutMs: 5000, signal: ctl.signal }).catch((e) => e.code);
  setTimeout(() => ctl.abort(), 100);
  r.ok('cancelar -> aborted', (await pending) === 'aborted');
  await new Promise((res) => setTimeout(res, 100));
  r.ok('cancelar cierra la conexion con la IA', fake.closedEarly === before + 1, fake.closedEarly - before);
  const pre = new AbortController(); pre.abort();
  r.ok('señal ya cancelada -> aborted', (await streamChat({ ...base, signal: pre.signal }).catch((e) => e.code)) === 'aborted');

  await fake.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
