'use strict';
// Estado de la IA y ajustes (personalidad, IA activada).
// NOTA: este archivo fue RECONSTRUIDO el 2026-10-11 a partir de lo que esperan el resto del backend,
// el frontend (js/ai/state.js) y tests/integration/api.test.js, porque el original se sobrescribio por error.
const express = require('express');
const { MemoryError } = require('../memory/store');
const { listPersonalities } = require('../ai/personalities');

const ALLOWED_SETTINGS = ['personality', 'ai'];

function createAiRouter({ store, ai }) {
  const router = express.Router();

  // La clave NUNCA sale de aqui: solo se informa si existe.
  async function status() {
    const state = await store.read();
    return {
      configured: Boolean(ai.apiKey),
      model: ai.apiKey ? ai.model : '',
      ai: state.settings.ai,
      personality: state.settings.personality,
      personalities: listPersonalities(),
      factCount: state.facts.length,
      conversationCount: state.conversation.length,
    };
  }

  router.get('/ai/status', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store').json(await status());
    } catch (err) { next(err); }
  });

  router.put('/settings', async (req, res, next) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ error: 'Ajustes no válidos.' });
      }
      const keys = Object.keys(body);
      if (!keys.length) return res.status(400).json({ error: 'No hay ajustes que cambiar.' });
      if (keys.some((k) => !ALLOWED_SETTINGS.includes(k))) {
        return res.status(400).json({ error: 'Ajuste desconocido.' });
      }
      await store.setSettings(body);
      return res.set('Cache-Control', 'no-store').json(await status());
    } catch (err) {
      if (err instanceof MemoryError) return res.status(400).json({ error: err.message });
      return next(err);
    }
  });

  return router;
}

module.exports = { createAiRouter };
