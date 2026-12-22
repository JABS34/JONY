'use strict';
// Documentos. Los archivos PDF y Word se leen en el navegador: aqui solo llega texto, por partes de menos de 16 KB.
const express = require('express');
const { createDocsService, LIMITS, STAGES, POLISH_ACTIONS } = require('../docs/service');
const { cleanText } = require('../planner/validate');
const { pick, cleanBlock, abortOnClose, guard, fail } = require('./helpers');

function createDocsRouter({ task, aiLimiter }) {
  const router = express.Router();
  const service = createDocsService({ task });
  const send = (res, json) => res.set('Cache-Control', 'no-store').json(json);

  router.post('/docs/summarize', aiLimiter, guard(async (req, res) => {
    const body = pick(req.body, ['text', 'stage'], ['text', 'stage']);
    if (!body || typeof body.text !== 'string' || !STAGES.includes(body.stage)) return fail(res, 'Falta el texto del documento.');
    const text = cleanBlock(body.text).trim();
    if (!text) return fail(res, 'El documento está vacío.');
    if (text.length > LIMITS.text) return fail(res, 'Esa parte del documento es demasiado larga.');
    return send(res, await service.summarize({ text, stage: body.stage, signal: abortOnClose(res) }));
  }));

  router.post('/docs/polish', aiLimiter, guard(async (req, res) => {
    const body = pick(req.body, ['text', 'action'], ['text', 'action']);
    if (!body || typeof body.text !== 'string' || !POLISH_ACTIONS.includes(body.action)) return fail(res, 'Falta el texto o la acción.');
    const text = cleanBlock(body.text).trim();
    if (!text) return fail(res, 'No hay texto que corregir.');
    if (text.length > LIMITS.polish) return fail(res, 'Para corregir con IA el máximo es ' + LIMITS.polish + ' caracteres. Hazlo por partes.');
    return send(res, await service.polish({ text, action: body.action, signal: abortOnClose(res) }));
  }));

  router.post('/docs/homework', aiLimiter, guard(async (req, res) => {
    const body = pick(req.body, ['topic', 'subject', 'instructions'], ['topic']);
    if (!body || Object.values(body).some((v) => typeof v !== 'string')) return fail(res, 'Indica el tema del trabajo.');
    const topic = cleanText(body.topic, LIMITS.topic);
    if (!topic) return fail(res, 'Indica el tema del trabajo.');
    const instructions = cleanBlock(body.instructions || '').trim();
    if (instructions.length > LIMITS.instructions) return fail(res, 'Las indicaciones son demasiado largas.');
    return send(res, await service.homework({ topic, subject: cleanText(body.subject || '', LIMITS.subject), instructions, signal: abortOnClose(res) }));
  }));

  return router;
}

module.exports = { createDocsRouter };
