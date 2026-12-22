'use strict';
// Memoria de JONY: recuerdos y conversacion guardada.
const express = require('express');
const { MemoryError } = require('../memory/store');

const STATUS = { empty: 400, invalid: 400, sensitive: 422, full: 409 };

function createMemoryRouter({ store }) {
  const router = express.Router();

  router.get('/memory', async (req, res, next) => {
    try {
      const state = await store.read();
      res.set('Cache-Control', 'no-store').json({ facts: state.facts, conversationCount: state.conversation.length });
    } catch (err) { next(err); }
  });

  router.post('/memory/facts', async (req, res, next) => {
    try {
      const text = req.body && typeof req.body === 'object' ? req.body.text : undefined;
      if (typeof text !== 'string') return res.status(400).json({ error: 'Falta el texto del recuerdo.' });
      const { fact, duplicate } = await store.addFact(text);
      return res.status(duplicate ? 200 : 201).json({ fact, duplicate });
    } catch (err) {
      if (err instanceof MemoryError) return res.status(STATUS[err.code] || 400).json({ code: err.code, error: err.message });
      return next(err);
    }
  });

  router.delete('/memory/facts/:id', async (req, res, next) => {
    try {
      if (!/^[0-9a-f-]{36}$/.test(req.params.id)) return res.status(400).json({ error: 'Identificador no válido.' });
      const removed = await store.removeFact(req.params.id);
      return removed ? res.status(204).end() : res.status(404).json({ error: 'Ese recuerdo no existe.' });
    } catch (err) { return next(err); }
  });

  router.delete('/memory/conversation', async (req, res, next) => {
    try {
      await store.clearConversation();
      res.status(204).end();
    } catch (err) { next(err); }
  });

  router.delete('/memory', async (req, res, next) => {
    try {
      await store.clearAll();
      res.status(204).end();
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = { createMemoryRouter };
