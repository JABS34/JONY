'use strict';
// Peticiones HTTP crudas contra el servidor de prueba (permite falsear Host, Origin y tipo de contenido).
const http = require('http');

function call(port, method, urlPath, { body, headers = {}, origin, raw } = {}) {
  return new Promise((resolve, reject) => {
    const payload = raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined;
    const h = { Host: 'localhost:' + port, ...headers };
    if (origin !== null) h.Origin = origin === undefined ? 'http://localhost:' + port : origin;
    if (payload !== undefined) { if (!h['Content-Type']) h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(payload); }
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers: h }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* no es JSON */ } resolve({ status: res.statusCode, headers: res.headers, text, json }); });
    });
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

module.exports = { call };
