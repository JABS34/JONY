'use strict';
// POST /api/chat: respuesta de la IA en streaming (una linea JSON por evento: delta, done o error).
const express = require('express');
const rateLimit = require('express-rate-limit');
const { AiError } = require('../ai/errors');

const MAX_MESSAGE = 2000;
const MAX_CONCURRENT = 2;

function cleanMessage(value) {
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

// Cada app crea su propio limitador y contador (asi las pruebas no se mezclan).
function createChatRouter({ chat }) {
  const router = express.Router();
  let active = 0;

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 'rate', error: 'Demasiadas preguntas seguidas. Espera un momento.' },
  });

  router.post('/chat', limiter, async (req, res) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    if (typeof body.message !== 'string') return res.status(400).json({ error: 'Falta el mensaje.' });
    const message = cleanMessage(body.message);
    if (!message) return res.status(400).json({ error: 'El mensaje está vacío.' });
    if (message.length > MAX_MESSAGE) return res.status(400).json({ error: 'El mensaje es demasiado largo (máximo ' + MAX_MESSAGE + ' caracteres).' });
    if (active >= MAX_CONCURRENT) return res.status(429).json({ code: 'busy', error: new AiError('busy').publicMessage });

    active += 1;
    let released = false;
    const release = () => { if (!released) { released = true; active -= 1; } };

    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    const controller = new AbortController();
    // Si el navegador se va (o cancela), se corta tambien la llamada a la IA.
    res.on('close', () => {
      release();
      if (!res.writableFinished) controller.abort();
    });
    const send = (obj) => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(obj) + '\n'); };

    try {
      await chat.run({ message, signal: controller.signal, onText: (text) => send({ t: 'delta', text }) });
      send({ t: 'done' });
    } catch (err) {
      if (!controller.signal.aborted) {
        let e = err;
        if (!(e instanceof AiError)) {
          console.error('[chat]', err && err.message ? err.message : err);
          e = new AiError('server');
        }
        send({ t: 'error', code: e.code, message: e.publicMessage });
      }
    } finally {
      res.end();
      release();
    }
    return undefined;
  });

  return router;
}

module.exports = { createChatRouter };
