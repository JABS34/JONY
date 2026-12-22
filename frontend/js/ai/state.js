// Estado compartido de la IA y los ajustes (personalidad, IA activada). Lo lee el diagnostico.
import * as api from '../core/api.js';
import { bus } from '../core/bus.js';
import { report } from '../core/registry.js';

const FILE = 'backend/ai/anthropic.js';

let current = {
  loaded: false, configured: false, model: '', ai: true, personality: 'amigo',
  personalities: [], factCount: 0, conversationCount: 0,
};

function publish() {
  if (!current.loaded) report('ai', 'IA (Claude)', FILE, 'warn', 'No se pudo consultar el estado');
  else if (!current.configured) report('ai', 'IA (Claude)', FILE, 'warn', 'Sin clave: modo local (mira el README)');
  else if (!current.ai) report('ai', 'IA (Claude)', FILE, 'warn', 'Desactivada por ti (di «activa la IA»)');
  else report('ai', 'IA (Claude)', FILE, 'ok', 'Modelo ' + current.model);
  bus.emit('ai-state', current);
}

export const get = () => current;

export async function refresh() {
  try {
    const json = await api.get('/api/ai/status');
    current = { ...current, ...json, loaded: true };
  } catch {
    current = { ...current, loaded: false };
  }
  publish();
  return current;
}

bus.on('data-restored', refresh);

export async function update(patch) {
  const json = await api.send('PUT', '/api/settings', patch);
  current = { ...current, ...json, loaded: true };
  publish();
  return current;
}
