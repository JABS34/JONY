'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Lector minimo de .env (sin dependencias). No pisa variables que ya existan en el sistema.
function loadDotEnv(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
loadDotEnv(path.join(ROOT, '.env'));

function parsePort(value) {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n >= 0 && n < 65536 ? n : 3000;
}

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function cleanKey(value) {
  const key = String(value || '').trim();
  return key.length >= 20 && !/\s/.test(key) ? key : '';
}

// Solo https (o http hacia tu propia maquina, para pruebas).
function safeBaseUrl(value) {
  const fallback = 'https://api.anthropic.com';
  if (!value) return fallback;
  try {
    const u = new URL(value);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.origin;
  } catch { /* se usa el valor por defecto */ }
  console.warn('ANTHROPIC_BASE_URL no es valida; se usa la direccion oficial.');
  return fallback;
}

// Nombres de host permitidos (evita ataques de "DNS rebinding" contra un servidor local).
const extraHosts = String(process.env.ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

const userName = String(process.env.USER_NAME || 'Jonathan').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) || 'Jonathan';

module.exports = Object.freeze({
  ROOT,
  FRONTEND_DIR: path.join(ROOT, 'frontend'),
  DATA_DIR: path.join(__dirname, 'data'),
  MEMORY_FILE: path.join(__dirname, 'data', 'memory.json'),
  PLANNER_FILE: path.join(__dirname, 'data', 'planner.json'),
  STUDY_FILE: path.join(__dirname, 'data', 'study.json'),
  BACKUP_DIR: path.join(__dirname, 'data', 'respaldos'),
  PORT: parsePort(process.env.PORT),
  // 127.0.0.1 = solo tu computadora. Cambia HOST solo si sabes lo que haces.
  HOST: process.env.HOST || '127.0.0.1',
  VERSION: require('../package.json').version,
  USER_NAME: userName,
  ALLOWED_HOSTS: Object.freeze(['localhost', '127.0.0.1', '[::1]', ...extraHosts]),
  // La clave vive SOLO aqui (servidor). Nunca se envia al navegador.
  AI: Object.freeze({
    apiKey: cleanKey(process.env.ANTHROPIC_API_KEY),
    model: String(process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001').trim(),
    baseUrl: safeBaseUrl(process.env.ANTHROPIC_BASE_URL),
    maxTokens: clampInt(process.env.AI_MAX_TOKENS, 100, 2000, 500),
    timeoutMs: 60000,
  }),
});
