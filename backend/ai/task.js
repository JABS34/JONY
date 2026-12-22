'use strict';
// Tareas puntuales de IA (sin historial): estudio, documentos, codigo y diagramas.
// Respeta el ajuste «IA desactivada» y nunca guarda lo que se le envia.
const { streamChat } = require('./anthropic');
const { AiError } = require('./errors');

const FIRST_TIMEOUT_MS = 50000;
const RETRY_TIMEOUT_MS = 30000;
const MAX_CONCURRENT = 2;

// Saca el objeto JSON de la respuesta. Acepta que venga entre ```; cualquier otra cosa se rechaza.
function parseJsonObject(text) {
  const clean = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  if (!clean.startsWith('{') || !clean.endsWith('}')) return null;
  try {
    const value = JSON.parse(clean);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function createAiTask({ ai, store }) {
  let active = 0;

  async function ensureReady() {
    if (!ai.apiKey) throw new AiError('no_key');
    const { settings } = await store.read();
    if (!settings.ai) throw new AiError('disabled');
  }

  async function call({ system, prompt, maxTokens, signal, timeoutMs }) {
    return streamChat({
      apiKey: ai.apiKey, baseUrl: ai.baseUrl, model: ai.model,
      system, messages: [{ role: 'user', content: prompt }], maxTokens, signal,
      timeoutMs: Math.min(timeoutMs, ai.timeoutMs),
    });
  }

  async function limited(fn) {
    await ensureReady();
    if (active >= MAX_CONCURRENT) throw new AiError('busy');
    active += 1;
    try { return await fn(); } finally { active -= 1; }
  }

  return {
    // -> { text, truncated }
    text: (opts) => limited(async () => {
      const { text, stopReason } = await call({ ...opts, timeoutMs: FIRST_TIMEOUT_MS });
      return { text: text.trim(), truncated: stopReason === 'max_tokens' };
    }),

    // validate(objeto) -> datos limpios, o null si algo no cumple. Reintenta una sola vez.
    json: (opts) => limited(async () => {
      for (const timeoutMs of [FIRST_TIMEOUT_MS, RETRY_TIMEOUT_MS]) {
        const { text } = await call({ ...opts, timeoutMs });
        const raw = parseJsonObject(text);
        const data = raw && opts.validate(raw);
        if (data) return data;
      }
      throw new AiError('format');
    }),
  };
}

module.exports = { createAiTask, parseJsonObject };
