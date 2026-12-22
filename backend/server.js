'use strict';
const express = require('express');
const config = require('./config');
const { applySecurity } = require('./middleware/security');
const healthRoute = require('./routes/health');
const portfolioRoute = require('./routes/portfolio');
const { MemoryStore } = require('./memory/store');
const { createChatService } = require('./ai/chat-service');
const { createChatRouter } = require('./routes/chat');
const { createAiRouter } = require('./routes/ai');
const { createMemoryRouter } = require('./routes/memory');
const { PlannerStore } = require('./planner/store');
const { createPlannerRouter } = require('./routes/planner');
const { StudyStore } = require('./study/store');
const { createStudyRouter } = require('./routes/study');
const { createDocsRouter } = require('./routes/docs');
const { createCodeRouter } = require('./routes/code');
const { BackupStore } = require('./backup/store');
const { createBackupRouter, importParser } = require('./routes/backup');
const { createAiTask } = require('./ai/task');
const { createAiLimiter } = require('./routes/helpers');

// options (solo para pruebas): { ai: {...}, memoryFile, plannerFile, studyFile, backupDir, store, planner, study }
function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');

  const ai = { ...config.AI, ...(options.ai || {}) };
  const store = options.store || new MemoryStore(options.memoryFile || config.MEMORY_FILE);
  const chat = createChatService({ ai, store, userName: config.USER_NAME });
  const planner = options.planner || new PlannerStore(options.plannerFile || config.PLANNER_FILE);
  const study = options.study || new StudyStore(options.studyFile || config.STUDY_FILE);
  // Con archivos de prueba, los respaldos van junto a ellos y nunca a backend/data.
  const backupDir = options.backupDir || (options.plannerFile ? options.plannerFile.replace(/\.json$/, '') + '-respaldos' : config.BACKUP_DIR);
  const backups = new BackupStore(backupDir, { memory: store, planner, study });
  const task = createAiTask({ ai, store });
  const aiLimiter = createAiLimiter(); // compartido por estudio, documentos, codigo y diagramas
  app.locals.store = store;
  app.locals.planner = planner;
  app.locals.study = study;

  applySecurity(app);

  app.use('/api/backup/import', importParser);
  app.use('/api', express.json({ limit: '16kb', strict: true }));
  app.use('/api', healthRoute);
  app.use('/api', portfolioRoute);
  app.use('/api', createAiRouter({ store, ai }));
  app.use('/api', createChatRouter({ chat }));
  app.use('/api', createMemoryRouter({ store }));
  app.use('/api', createPlannerRouter({ planner, memory: store }));
  app.use('/api', createStudyRouter({ study, task, aiLimiter }));
  app.use('/api', createDocsRouter({ task, aiLimiter }));
  app.use('/api', createCodeRouter({ task, aiLimiter }));
  app.use('/api', createBackupRouter({ backups }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'No encontrado' }));

  app.use(
    express.static(config.FRONTEND_DIR, {
      dotfiles: 'ignore',
      index: 'index.html',
      etag: true,
      setHeaders(res) {
        // Revalida siempre (rapido por ETag/304) para que tus cambios se vean al recargar.
        res.setHeader('Cache-Control', 'no-cache');
      },
    })
  );

  app.use((req, res) => res.status(404).type('text/plain').send('404 - No encontrado'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = Number(err && (err.status || err.statusCode));
    if (status >= 400 && status < 500) {
      return res.status(status).json({ error: status === 413 ? 'El mensaje es demasiado grande.' : 'Solicitud no valida' });
    }
    console.error('[error]', err && err.message ? err.message : err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

function start() {
  const app = createApp();
  const server = app.listen(config.PORT, config.HOST, () => {
    const { port } = server.address();
    console.log('');
    console.log('  JONY en linea  ->  http://localhost:' + port);
    console.log(config.AI.apiKey
      ? '  IA: conectada (modelo ' + config.AI.model + ')'
      : '  IA: sin clave -> modo local. Mira el README, seccion "Conectar la IA".');
    console.log('  (Ctrl+C para apagar)');
    console.log('');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error('El puerto ' + config.PORT + ' ya esta en uso. Cierra el otro programa o usa otro puerto:');
      console.error('  Windows (cmd):  set PORT=3100 && npm start');
    } else {
      console.error('No se pudo iniciar el servidor:', err.message);
    }
    process.exit(1);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return server;
}

if (require.main === module) start();

module.exports = { createApp, start };
