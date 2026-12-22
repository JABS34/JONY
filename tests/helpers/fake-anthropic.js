'use strict';
// Servidor falso de la API de Anthropic para probar sin internet ni clave real.
const http = require('http');

function startFakeAnthropic() {
  const fake = { requests: [], mode: 'ok', reply: 'Hola, soy una respuesta de prueba. Funciona bien.', closedEarly: 0, url: '' };
  const sockets = new Set();

  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/messages') { res.writeHead(404); return res.end(); }
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let body = null;
      try { body = JSON.parse(raw); } catch { /* cuerpo invalido */ }
      fake.requests.push({ headers: req.headers, body });
      res.on('close', () => { if (!res.writableEnded) fake.closedEarly += 1; });

      const fail = (status, type, message) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ type: 'error', error: { type, message } }));
      };
      switch (fake.mode) {
        case '401': return fail(401, 'authentication_error', 'invalid x-api-key');
        case '404': return fail(404, 'not_found_error', 'model: nope');
        case '429': return fail(429, 'rate_limit_error', 'slow down');
        case '529': return fail(529, 'overloaded_error', 'Overloaded');
        case '500': return fail(500, 'api_error', 'boom');
        case 'credit': return fail(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.');
        case 'bad': return fail(400, 'invalid_request_error', 'messages: bad');
        case 'hang': return undefined; // nunca responde
        default: break;
      }

      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const send = (event, data) => res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n');
      send('message_start', { type: 'message_start', message: { id: 'msg_1', role: 'assistant', content: [] } });
      send('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
      send('ping', { type: 'ping' });

      if (fake.mode === 'empty') {
        send('message_stop', { type: 'message_stop' });
        return res.end();
      }
      const text = fake.reply;
      const third = Math.ceil(text.length / 3);
      const parts = [text.slice(0, third), text.slice(third, third * 2), text.slice(third * 2)].filter(Boolean);
      let i = 0;
      const tick = () => {
        if (res.destroyed) return;
        if (i < parts.length) {
          send('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: parts[i++] } });
          return setTimeout(tick, 15);
        }
        if (fake.mode === 'stream-error') {
          send('error', { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
          return res.end();
        }
        send('content_block_stop', { type: 'content_block_stop', index: 0 });
        send('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 10 } });
        send('message_stop', { type: 'message_stop' });
        return res.end();
      };
      tick();
      return undefined;
    });
    return undefined;
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      fake.url = 'http://127.0.0.1:' + server.address().port;
      fake.close = () => new Promise((r) => { for (const s of sockets) s.destroy(); server.close(r); });
      resolve(fake);
    });
  });
}

module.exports = { startFakeAnthropic };
