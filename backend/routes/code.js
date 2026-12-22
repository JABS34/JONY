'use strict';
// Modo programador (explicar, buscar errores, mejorar) y generador de diagramas.
const express = require('express');
const { createCodeService, LIMITS, ACTIONS } = require('../code/service');
const { cleanText } = require('../planner/validate');
const { pick, cleanBlock, abortOnClose, guard, fail } = require('./helpers');

function createCodeRouter({ task, aiLimiter }) {
  const router = express.Router();
  const service = createCodeService({ task });
  const send = (res, json) => res.set('Cache-Control', 'no-store').json(json);

  router.post('/code/assist', aiLimiter, guard(async (req, res) => {
    const body = pick(req.body, ['action', 'language', 'code'], ['action', 'code']);
    if (!body || !ACTIONS.includes(body.action) || typeof body.code !== 'string' || (body.language !== undefined && typeof body.language !== 'string')) return fail(res, 'Falta el código o la acción.');
    const code = cleanBlock(body.code);
    if (!code.trim()) return fail(res, 'Pega primero el código.');
    if (code.length > LIMITS.code) return fail(res, 'El código es demasiado largo. Envía un fragmento más pequeño.');
    return send(res, await service.assist({ action: body.action, language: cleanText(body.language || '', LIMITS.language), code, signal: abortOnClose(res) }));
  }));

  router.post('/code/diagram', aiLimiter, guard(async (req, res) => {
    const body = pick(req.body, ['description'], ['description']);
    const description = body && typeof body.description === 'string' ? cleanBlock(body.description).trim() : '';
    if (!description) return fail(res, 'Describe el proceso que quieres dibujar.');
    if (description.length > LIMITS.description) return fail(res, 'La descripción es demasiado larga.');
    return send(res, await service.diagram({ description, signal: abortOnClose(res) }));
  }));

  return router;
}

module.exports = { createCodeRouter };
