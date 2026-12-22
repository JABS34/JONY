'use strict';
// Estudio: materias, quizzes y tarjetas, resumenes, resultados y cronometro.
const express = require('express');
const { StudyStoreError } = require('../study/store');
const { StudyError, createGenerator } = require('../study/generator');
const V = require('../study/validate');
const { pick, cleanBlock, abortOnClose, guard, fail } = require('./helpers');

const STATUS = { invalid: 400, empty: 400, full: 409, notfound: 404, busy: 409, running: 409, idle: 409 };
const TIMER_ACTIONS = ['start', 'pause', 'resume', 'stop', 'cancel'];
const MAX_TEXT = 14000;

function createStudyRouter({ study, task, aiLimiter }) {
  const router = express.Router();
  const generator = createGenerator({ task });
  const g = (handler) => guard(handler, { Klass: StudyStoreError, status: STATUS });

  router.get('/study', g(async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await study.read());
  }));

  router.post('/study/subjects', g(async (req, res) => {
    const body = pick(req.body, ['name'], ['name']);
    if (!body || typeof body.name !== 'string') return fail(res, 'Falta el nombre de la materia.');
    const out = await study.addSubject(body.name);
    return res.status(out.duplicate ? 200 : 201).json(out);
  }));

  router.delete('/study/subjects/:id', g(async (req, res) => {
    if (!V.isValidId(req.params.id)) return fail(res, 'Identificador no válido.');
    return res.json(await study.removeSubject(req.params.id));
  }));

  router.post('/study/generate', aiLimiter, g(async (req, res) => {
    const body = pick(req.body, ['subject', 'kind', 'count', 'topic'], ['subject', 'kind']);
    if (!body || typeof body.subject !== 'string' || !V.KINDS.includes(body.kind)) return fail(res, 'Indica la materia y si quieres quiz o tarjetas.');
    const count = body.count === undefined ? V.LIMITS.defaultCount : body.count;
    if (!V.isValidCount(count)) return fail(res, 'La cantidad debe estar entre ' + V.LIMITS.minCount + ' y ' + V.LIMITS.maxCount + '.');
    if (body.topic !== undefined && typeof body.topic !== 'string') return fail(res, 'El tema no es válido.');
    const topic = V.cleanText(body.topic || '', V.LIMITS.topic + 1);
    if (topic.length > V.LIMITS.topic) return fail(res, 'El tema es demasiado largo.');
    const subject = await study.subject(body.subject);
    if (!subject) return res.status(404).json({ error: 'Esa materia no existe.' });
    try {
      const out = await generator.generate({ subject, kind: body.kind, count, topic, signal: abortOnClose(res) });
      return res.set('Cache-Control', 'no-store').json({ subject: subject.id, kind: body.kind, ...out });
    } catch (err) {
      if (err instanceof StudyError) return res.status(422).json({ code: err.code, error: err.message });
      throw err;
    }
  }));

  router.post('/study/summary', aiLimiter, g(async (req, res) => {
    const body = pick(req.body, ['text', 'topic']);
    const text = body && typeof body.text === 'string' ? cleanBlock(body.text).trim() : '';
    const topic = body && typeof body.topic === 'string' ? V.cleanText(body.topic, V.LIMITS.topic) : '';
    if (Boolean(text) === Boolean(topic)) return fail(res, 'Envía un texto para resumir o un tema (uno de los dos).');
    if (text.length > MAX_TEXT) return fail(res, 'El texto es demasiado largo.');
    if (text && text.length < 80) return fail(res, 'El texto es muy corto para resumirlo.');
    return res.set('Cache-Control', 'no-store').json(await generator.summarize({ text, topic, signal: abortOnClose(res) }));
  }));

  router.post('/study/results', g(async (req, res) => {
    const keys = ['subject', 'kind', 'correct', 'total'];
    const body = pick(req.body, keys, keys);
    const ok = body && typeof body.subject === 'string' && V.KINDS.includes(body.kind) &&
      Number.isInteger(body.total) && body.total >= 1 && body.total <= V.LIMITS.maxCount &&
      Number.isInteger(body.correct) && body.correct >= 0 && body.correct <= body.total;
    if (!ok) return fail(res, 'Resultado no válido.');
    return res.status(201).json(await study.addResult(body));
  }));

  router.post('/study/timer', g(async (req, res) => {
    const body = pick(req.body, ['action', 'subject'], ['action']);
    const starting = body && body.action === 'start';
    if (!body || !TIMER_ACTIONS.includes(body.action) || starting !== (typeof body.subject === 'string')) return fail(res, 'Acción del cronómetro no válida.');
    return res.json(await study.timer(body.action, body.subject));
  }));

  return router;
}

module.exports = { createStudyRouter };
