// Estado compartido del modo estudio: materias, cronometro, sesiones y resultados (todo vive en el servidor).
import * as api from '../core/api.js';
import { bus } from '../core/bus.js';
import { CONFIG } from '../core/config.js';

let data = { subjects: [], sessions: [], results: [], active: null, today: '' };
let loaded = false;
let loading = null;
let readAt = 0; // momento de la ultima lectura: el cronometro se dibuja desde ahi sin preguntar al servidor cada segundo

const LONG = { timeoutMs: CONFIG.aiTaskTimeoutMs };

function accept(json) {
  data = json;
  loaded = true;
  readAt = Date.now();
  bus.emit('study-changed');
  return data;
}

export const get = () => data;
export const isLoaded = () => loaded;
export const nameOf = (id) => (data.subjects.find((s) => s.id === id) || { name: 'Materia borrada' }).name;

export function load(force = false) {
  if (loaded && !force) return Promise.resolve(data);
  if (!loading) loading = api.get('/api/study').then(accept).finally(() => { loading = null; });
  return loading;
}

bus.on('data-restored', () => load(true).catch(() => {}));

export function activeSeconds() {
  const a = data.active;
  if (!a) return 0;
  return a.paused ? a.seconds : a.seconds + Math.floor((Date.now() - readAt) / 1000);
}

export async function timer(action, subject) {
  const { saved, state } = await api.send('POST', '/api/study/timer', subject ? { action, subject } : { action });
  accept(state);
  return saved;
}

export async function addSubject(name) {
  const out = await api.send('POST', '/api/study/subjects', { name });
  await load(true);
  return out;
}

export const removeSubject = async (id) => accept(await api.send('DELETE', '/api/study/subjects/' + id));
export const addResult = async (result) => accept(await api.send('POST', '/api/study/results', result));
export const generate = (body, signal) => api.send('POST', '/api/study/generate', body, { ...LONG, signal });
export const summarize = (body) => api.send('POST', '/api/study/summary', body, LONG);
