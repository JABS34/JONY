'use strict';
// Cliente minimo de la API de Anthropic (Messages con streaming). Sin dependencias: usa fetch de Node.
const { AiError } = require('./errors');

// Lector de Server-Sent Events: tolera trozos partidos en cualquier punto, CRLF y comentarios.
function createSseParser(onEvent) {
  let buffer = '';
  let event = '';
  let data = [];

  const dispatch = () => {
    if (data.length) onEvent({ event: event || 'message', data: data.join('\n') });
    event = '';
    data = [];
  };
  const line = (text) => {
    if (text === '') return dispatch();
    if (text.startsWith(':')) return undefined; // comentario
    const i = text.indexOf(':');
    const field = i === -1 ? text : text.slice(0, i);
    let value = i === -1 ? '' : text.slice(i + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
    return undefined;
  };

  return {
    push(chunk) {
      buffer += chunk;
      for (;;) {
        const m = /\r\n|\n|\r(?!$)/.exec(buffer); // un \r al final puede ser la mitad de un \r\n
        if (!m) break;
        const text = buffer.slice(0, m.index);
        buffer = buffer.slice(m.index + m[0].length);
        line(text);
      }
    },
    end() {
      if (buffer.endsWith('\r')) buffer = buffer.slice(0, -1);
      if (buffer) line(buffer);
      buffer = '';
      dispatch();
    },
  };
}

const CREDIT = /credit balance|billing|payment|insufficient/i;

function errorForStatus(status, upstreamMessage) {
  if (status === 401 || status === 403) return new AiError('auth', status);
  if (status === 402) return new AiError('billing', status);
  if (status === 404) return new AiError('model', status);
  if (status === 429) return new AiError('rate', status);
  if (status === 529 || status >= 500) return new AiError('overloaded', status);
  if (status === 400 || status === 413 || status === 422) {
    return new AiError(CREDIT.test(upstreamMessage || '') ? 'billing' : 'bad_request', status);
  }
  return new AiError('server', status);
}

function errorForStream(err) {
  const type = err && err.type;
  if (type === 'overloaded_error') return new AiError('overloaded');
  if (type === 'rate_limit_error') return new AiError('rate');
  if (type === 'authentication_error' || type === 'permission_error') return new AiError('auth');
  if (type === 'invalid_request_error' && CREDIT.test((err && err.message) || '')) return new AiError('billing');
  return new AiError('server');
}

// Devuelve { text, stopReason }. onText recibe cada trozo a medida que llega.
async function streamChat({ apiKey, baseUrl, model, system, messages, maxTokens, timeoutMs = 60000, signal, onText }) {
  if (signal && signal.aborted) throw new AiError('aborted');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal) signal.addEventListener('abort', onAbort, { once: true });
  // Segun por que se corto: tiempo agotado, cancelado por el usuario o falla de red.
  const why = (fallback) => {
    if (timedOut) return new AiError('timeout');
    if (signal && signal.aborted) return new AiError('aborted');
    return new AiError(fallback);
  };

  try {
    let res;
    try {
      res = await fetch(baseUrl + '/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages, stream: true }),
        signal: controller.signal,
      });
    } catch {
      throw why('network');
    }

    if (!res.ok) {
      let upstream = '';
      try {
        const json = JSON.parse((await res.text()).slice(0, 4000));
        if (json && json.error && typeof json.error.message === 'string') upstream = json.error.message;
      } catch { /* cuerpo que no es JSON */ }
      throw errorForStatus(res.status, upstream);
    }

    let text = '';
    let stopReason = null;
    let streamError = null;
    const parser = createSseParser(({ data }) => {
      let evt;
      try { evt = JSON.parse(data); } catch { return; }
      if (evt.type === 'content_block_delta' && evt.delta && evt.delta.type === 'text_delta' && typeof evt.delta.text === 'string') {
        text += evt.delta.text;
        if (onText) { try { onText(evt.delta.text); } catch { /* un fallo al mostrar no corta la respuesta */ } }
      } else if (evt.type === 'message_delta' && evt.delta && evt.delta.stop_reason) {
        stopReason = evt.delta.stop_reason;
      } else if (evt.type === 'error') {
        streamError = errorForStream(evt.error);
      }
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        let chunk;
        try {
          chunk = await reader.read();
        } catch {
          throw why('network');
        }
        if (chunk.done) break;
        parser.push(decoder.decode(chunk.value, { stream: true }));
        if (streamError) break;
      }
      parser.push(decoder.decode());
      parser.end();
    } finally {
      try { await reader.cancel(); } catch { /* ya cerrado */ }
    }

    if (streamError) throw streamError;
    if (!text.trim()) throw new AiError('empty');
    return { text, stopReason };
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

module.exports = { createSseParser, streamChat };
