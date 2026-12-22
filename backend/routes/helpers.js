'use strict';
// Piezas compartidas por las rutas que usan IA: cuerpos estrictos, limite propio, cancelacion y errores claros.
const rateLimit = require('express-rate-limit');
const { AiError } = require('../ai/errors');

const AI_STATUS = { no_key: 503, disabled: 409, rate: 429, busy: 429, overloaded: 503, timeout: 504, network: 502 };

// Solo estas claves, y ninguna otra. Devuelve null si el cuerpo no cumple.
function pick(body, allowed, required = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (Object.keys(body).some((k) => !allowed.includes(k))) return null;
  if (required.some((k) => !Object.prototype.hasOwnProperty.call(body, k))) return null;
  return body;
}

// Conserva saltos de linea y tabuladores (codigo, documentos); quita el resto de caracteres de control.
function cleanBlock(value) {
  return String(value).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

function createAiLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 'rate', error: 'Demasiadas peticiones seguidas a la IA. Espera un momento.' },
  });
}

// Si el navegador se va, tambien se corta la llamada a la IA.
function abortOnClose(res) {
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableFinished) controller.abort(); });
  return controller.signal;
}

function sendAiError(res, err) {
  if (res.headersSent || res.destroyed) return;
  res.status(AI_STATUS[err.code] || 502).json({ code: err.code, error: err.publicMessage });
}

// Envuelve un manejador: errores de IA con su mensaje, los propios (Klass) con su codigo y el resto al manejador general.
function guard(handler, { Klass, status = {} } = {}) {
  return async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof AiError) return sendAiError(res, err);
      if (Klass && err instanceof Klass) return res.status(status[err.code] || 400).json({ code: err.code, error: err.message });
      return next(err);
    }
    return undefined;
  };
}

const fail = (res, message) => res.status(400).json({ error: message });

module.exports = { pick, cleanBlock, createAiLimiter, abortOnClose, guard, fail };
