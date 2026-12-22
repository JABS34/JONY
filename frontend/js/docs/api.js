// Llamadas al servidor para documentos y codigo.
import * as api from '../core/api.js';
import { CONFIG } from '../core/config.js';

const long = (signal) => ({ timeoutMs: CONFIG.aiTaskTimeoutMs, signal });
export const summarizePart = (text, stage, signal) => api.send('POST', '/api/docs/summarize', { text, stage }, long(signal));
export const polish = (text, action) => api.send('POST', '/api/docs/polish', { text, action }, long());
export const homework = (body) => api.send('POST', '/api/docs/homework', body, long());
export const assist = (body, signal) => api.send('POST', '/api/code/assist', body, long(signal));
export const diagram = (description) => api.send('POST', '/api/code/diagram', { description }, long());
