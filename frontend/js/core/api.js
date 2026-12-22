// Cliente de la API del servidor. Siempre JSON, mismo origen, con tiempo maximo.
import { CONFIG } from './config.js';

export class ApiError extends Error {
  constructor(message, code = 'server', status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

function linkSignal(external, internal) {
  if (!external) return () => {};
  if (external.aborted) { internal.abort(); return () => {}; }
  const onAbort = () => internal.abort();
  external.addEventListener('abort', onAbort, { once: true });
  return () => external.removeEventListener('abort', onAbort);
}

async function request(method, path, body, { signal, timeoutMs = CONFIG.apiTimeoutMs } = {}) {
  const controller = new AbortController();
  const unlink = linkSignal(signal, controller);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const init = { method, signal: controller.signal, credentials: 'same-origin', cache: 'no-store', headers: {} };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(path, init);
    } catch (err) {
      if (signal && signal.aborted) throw err;
      throw new ApiError(timedOut ? 'El servidor no respondió a tiempo.' : 'No pude conectar con el servidor.', timedOut ? 'timeout' : 'network');
    }
    if (res.status === 204) return null;
    let json = null;
    try { json = await res.json(); } catch { /* sin cuerpo JSON */ }
    if (!res.ok) throw new ApiError((json && json.error) || 'El servidor respondió HTTP ' + res.status, (json && json.code) || 'server', res.status);
    return json;
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

export const get = (path, opts) => request('GET', path, undefined, opts);
export const send = (method, path, body, opts) => request(method, path, body, opts);

// Pregunta a la IA. onDelta recibe cada trozo de texto a medida que llega.
export async function streamChat(message, { signal, onDelta }) {
  const controller = new AbortController();
  const unlink = linkSignal(signal, controller);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, CONFIG.chatTimeoutMs);
  try {
    let res;
    try {
      res = await fetch('/api/chat', {
        method: 'POST',
        signal: controller.signal,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
    } catch (err) {
      if (signal && signal.aborted) throw err;
      throw new ApiError(timedOut ? 'La IA tardó demasiado en responder.' : 'No pude conectar con el servidor.', timedOut ? 'timeout' : 'network');
    }
    if (!res.ok) {
      let json = null;
      try { json = await res.json(); } catch { /* sin cuerpo */ }
      throw new ApiError((json && json.error) || 'El servidor respondió HTTP ' + res.status, 'server', res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let done = false;
    const handle = (line) => {
      if (!line.trim()) return;
      let evt;
      try { evt = JSON.parse(line); } catch { return; }
      if (evt.t === 'delta' && typeof evt.text === 'string') onDelta(evt.text);
      else if (evt.t === 'done') done = true;
      else if (evt.t === 'error') throw new ApiError(String(evt.message || 'Algo salió mal con la IA.'), String(evt.code || 'server'));
    };
    try {
      for (;;) {
        const { done: finished, value } = await reader.read();
        if (finished) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n')) >= 0) {
          handle(buffer.slice(0, idx));
          buffer = buffer.slice(idx + 1);
        }
      }
      buffer += decoder.decode();
      handle(buffer);
    } catch (err) {
      if (err instanceof ApiError || (signal && signal.aborted)) throw err;
      throw new ApiError(timedOut ? 'La IA tardó demasiado en responder.' : 'Se cortó la conexión con el servidor.', timedOut ? 'timeout' : 'network');
    }
    if (!done) throw new ApiError('Se cortó la respuesta de la IA.', 'network');
  } finally {
    clearTimeout(timer);
    unlink();
  }
}
