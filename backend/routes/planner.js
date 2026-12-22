'use strict';
// Agenda: tareas, recordatorios, habitos y buscador. Valida de forma estricta todo lo que llega.
const fs = require('fs/promises');
const path = require('path');
const express = require('express');
const config = require('../config');
const { PlannerError } = require('../planner/store');
const { isValidId, isValidDate } = require('../planner/validate');
const { search } = require('../planner/search');

const STATUS = { invalid: 400, empty: 400, date: 400, time: 400, instant: 400, full: 409, notfound: 404 };

// Solo estas claves, y ninguna otra.
function pick(body, allowed, { required = [], minKeys = 0 } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.length < minKeys || keys.some((k) => !allowed.includes(k))) return null;
  if (required.some((k) => !(k in body))) return null;
  return body;
}

async function readPortfolio() {
  try {
    const text = (await fs.readFile(path.join(config.DATA_DIR, 'portfolio.json'), 'utf8')).replace(/^\uFEFF/, '');
    const json = JSON.parse(text);
    return json && typeof json === 'object' ? json : {};
  } catch {
    return {};
  }
}

function createPlannerRouter({ planner, memory }) {
  const router = express.Router();
  const fail = (res, message) => res.status(400).json({ error: message });

  const guarded = (handler) => async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof PlannerError) return res.status(STATUS[err.code] || 400).json({ code: err.code, error: err.message });
      return next(err);
    }
  };
  const needId = (req, res) => {
    if (isValidId(req.params.id)) return true;
    res.status(400).json({ error: 'Identificador no válido.' });
    return false;
  };

  router.get('/planner', guarded(async (req, res) => {
    const { tasks, reminders, habits } = await planner.read();
    res.set('Cache-Control', 'no-store').json({ tasks, reminders, habits });
  }));

  // ---- Tareas ----
  router.post('/tasks', guarded(async (req, res) => {
    const body = pick(req.body, ['title', 'due', 'time'], { required: ['title'] });
    if (!body || typeof body.title !== 'string') return fail(res, 'Falta el título de la tarea.');
    const task = await planner.addTask({ title: body.title, due: body.due ?? null, time: body.time ?? null });
    res.status(201).json({ task });
  }));

  router.put('/tasks/:id', guarded(async (req, res) => {
    if (!needId(req, res)) return;
    const body = pick(req.body, ['title', 'due', 'time', 'done'], { minKeys: 1 });
    if (!body) return fail(res, 'Cambios no válidos.');
    res.json({ task: await planner.updateTask(req.params.id, body) });
  }));

  router.delete('/tasks/:id', guarded(async (req, res) => {
    if (!needId(req, res)) return;
    return (await planner.removeTask(req.params.id)) ? res.status(204).end() : res.status(404).json({ error: 'Esa tarea no existe.' });
  }));

  // ---- Recordatorios ----
  router.post('/reminders', guarded(async (req, res) => {
    const body = pick(req.body, ['text', 'at'], { required: ['text', 'at'] });
    if (!body || typeof body.text !== 'string' || typeof body.at !== 'string') return fail(res, 'Faltan el texto y la fecha del recordatorio.');
    res.status(201).json({ reminder: await planner.addReminder({ text: body.text, at: body.at }) });
  }));

  router.put('/reminders/:id', guarded(async (req, res) => {
    if (!needId(req, res)) return;
    const body = pick(req.body, ['text', 'at', 'fired'], { minKeys: 1 });
    if (!body) return fail(res, 'Cambios no válidos.');
    res.json({ reminder: await planner.updateReminder(req.params.id, body) });
  }));

  router.delete('/reminders/:id', guarded(async (req, res) => {
    if (!needId(req, res)) return;
    return (await planner.removeReminder(req.params.id)) ? res.status(204).end() : res.status(404).json({ error: 'Ese recordatorio no existe.' });
  }));

  // ---- Habitos ----
  router.post('/habits', guarded(async (req, res) => {
    const body = pick(req.body, ['name', 'goal'], { required: ['name'] });
    if (!body || typeof body.name !== 'string') return fail(res, 'Falta el nombre del hábito.');
    const { habit, duplicate } = await planner.addHabit({ name: body.name, goal: body.goal ?? 7 });
    res.status(duplicate ? 200 : 201).json({ habit, duplicate });
  }));

  router.put('/habits/:id/days', guarded(async (req, res) => {
    if (!needId(req, res)) return;
    const body = pick(req.body, ['date', 'done'], { required: ['date', 'done'] });
    if (!body || !isValidDate(body.date) || typeof body.done !== 'boolean') return fail(res, 'Indica una fecha válida y si lo hiciste.');
    res.json({ habit: await planner.setHabitDay(req.params.id, body.date, body.done) });
  }));

  router.delete('/habits/:id', guarded(async (req, res) => {
    if (!needId(req, res)) return;
    return (await planner.removeHabit(req.params.id)) ? res.status(204).end() : res.status(404).json({ error: 'Ese hábito no existe.' });
  }));

  // ---- Buscador ----
  router.get('/search', guarded(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2 || q.length > 100) return fail(res, 'Escribe entre 2 y 100 caracteres para buscar.');
    const [data, mem, portfolio] = await Promise.all([planner.read(), memory.read(), readPortfolio()]);
    res.set('Cache-Control', 'no-store').json({ query: q, results: search({ query: q, planner: data, facts: mem.facts, portfolio }) });
  }));

  return router;
}

module.exports = { createPlannerRouter };
