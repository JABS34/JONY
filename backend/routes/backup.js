'use strict';
// Respaldo y restauracion. Importar admite archivos grandes: por eso tiene su propio limite de tamano.
const express = require('express');
const { BackupError } = require('../backup/store');
const { pick, guard, fail } = require('./helpers');

const STATUS = { invalid: 400, notfound: 404, none: 404 };
const IMPORT_LIMIT = '6mb';

// Va ANTES del lector general de 16 KB, solo para esta ruta.
const importParser = express.json({ limit: IMPORT_LIMIT, strict: true });

function createBackupRouter({ backups }) {
  const router = express.Router();
  const g = (handler) => guard(handler, { Klass: BackupError, status: STATUS });
  const send = (res, json, status = 200) => res.status(status).set('Cache-Control', 'no-store').json(json);

  router.get('/backup', g(async (req, res) => send(res, { backups: await backups.list() })));

  router.post('/backup', g(async (req, res) => {
    if (!pick(req.body, [])) return fail(res, 'Solicitud no válida.');
    return send(res, await backups.create(), 201);
  }));

  router.get('/backup/:name', g(async (req, res) => send(res, await backups.load(req.params.name))));

  router.post('/backup/restore', g(async (req, res) => {
    const body = pick(req.body, ['name'], ['name']);
    if (!body || typeof body.name !== 'string') return fail(res, 'Indica qué respaldo quieres restaurar.');
    return send(res, await backups.restore(body.name));
  }));

  router.post('/backup/import', g(async (req, res) => {
    const body = pick(req.body, ['backup'], ['backup']);
    if (!body) return fail(res, 'Falta el archivo de respaldo.');
    return send(res, await backups.import(body.backup));
  }));

  return router;
}

module.exports = { createBackupRouter, importParser };
