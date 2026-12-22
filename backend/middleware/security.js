'use strict';
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('../config');

function hostnameOf(hostHeader) {
  const h = String(hostHeader || '').toLowerCase();
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    return end === -1 ? h : h.slice(0, end + 1);
  }
  return h.split(':')[0];
}

function hostGuard(req, res, next) {
  if (!config.ALLOWED_HOSTS.includes(hostnameOf(req.headers.host))) {
    return res.status(421).type('text/plain').send('Host no permitido');
  }
  next();
}

const isApi = (req) => req.path === '/api' || req.path.startsWith('/api/');

// La pagina solo se lee (GET/HEAD). Las escrituras solo existen dentro de /api.
function methodGuard(req, res, next) {
  const m = req.method;
  if (m === 'GET' || m === 'HEAD') return next();
  if (isApi(req) && (m === 'POST' || m === 'PUT' || m === 'DELETE')) return next();
  res.set('Allow', 'GET, HEAD');
  return res.status(405).type('text/plain').send('Metodo no permitido');
}

// Proteccion CSRF: una pagina ajena no puede escribir en tu servidor local ni gastar tu clave de IA.
// Toda escritura debe traer Origin igual a este mismo sitio (host y puerto) y cuerpo JSON.
function writeGuard(req, res, next) {
  if (!isApi(req) || req.method === 'GET' || req.method === 'HEAD') return next();
  const deny = () => res.status(403).json({ error: 'Origen no permitido.' });
  const origin = req.headers.origin;
  if (typeof origin !== 'string') return deny();
  let same = false;
  try { same = new URL(origin).host === req.headers.host; } catch { /* Origin: null u otro invalido */ }
  if (!same) return deny();
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return deny();
  if ((req.method === 'POST' || req.method === 'PUT') && req.is('application/json') === false) {
    return res.status(415).json({ error: 'Se esperaba application/json.' });
  }
  return next();
}

function permissionsPolicy(req, res, next) {
  // Micro y camara quedan reservados para las funciones de voz y gestos (solo este sitio).
  res.setHeader(
    'Permissions-Policy',
    'microphone=(self), camera=(self), geolocation=(), payment=(), usb=(), serial=()'
  );
  next();
}

function applySecurity(app) {
  app.use(hostGuard);
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          mediaSrc: ["'self'"],
          workerSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
    })
  );
  app.use(permissionsPolicy);
  app.use(methodGuard);
  app.use(writeGuard);
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 120,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Demasiadas peticiones, espera un momento.' },
    })
  );
}

module.exports = { applySecurity, hostnameOf };
