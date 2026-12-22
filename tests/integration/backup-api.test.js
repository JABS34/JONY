'use strict';
// Respaldos: crear, listar, descargar, restaurar, importar, limites y seguridad.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../../backend/server');
const { MAX_FILES } = require('../../backend/backup/store');
const { call } = require('../helpers/http');
const { makeReporter } = require('../helpers/harness');

const r = makeReporter('integration/backup-api');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jony-bapi-'));
const KEY = 'sk-ant-test-key-1234567890';

(async () => {
  const dir = path.join(tmp, 'respaldos');
  const f = (k) => path.join(tmp, k + '.json');
  const app = createApp({ ai: { apiKey: KEY }, memoryFile: f('m'), plannerFile: f('p'), studyFile: f('s'), backupDir: dir });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((res) => server.once('listening', res));
  const api = (m, p, o) => call(server.address().port, m, '/api' + p, o);
  const { planner, store, study } = app.locals;

  let res = await api('GET', '/backup');
  r.ok('al inicio no hay respaldos ni carpeta', res.status === 200 && res.json.backups.length === 0 && !fs.existsSync(dir));
  await planner.addTask({ title: 'Entregar informe' });
  await planner.addHabit({ name: 'Leer' });
  await planner.addReminder({ text: 'Viejo', at: new Date(Date.now() + 60000).toISOString() });
  await store.addFact('Me gusta el ceviche');
  await store.setSettings({ personality: 'stark', ai: false });
  await study.addSubject('Cálculo');
  await study.timer('start', 'redes');
  res = await api('POST', '/backup', { body: {} });
  r.ok('crea el respaldo', res.status === 201 && res.json.counts.tasks === 1 && res.json.counts.facts === 1, res.text);
  const { name } = res.json;
  res = await api('GET', '/backup/' + name);
  const file = res.json;
  r.ok('se descarga completo y sin la clave', file.app === 'JONY' && file.data.planner.tasks[0].title === 'Entregar informe' && !res.text.includes(KEY) && res.headers['cache-control'] === 'no-store');
  r.ok('el cronometro en marcha no se guarda', file.data.study.active === null);

  // Cambia todo y vuelve atras.
  await planner.removeTask(file.data.planner.tasks[0].id);
  await planner.addTask({ title: 'Nueva' });
  await store.clearAll();
  res = await api('POST', '/backup/restore', { body: { name } });
  let now = await planner.read();
  r.ok('restaura agenda, memoria, ajustes y estudio', res.status === 200 && now.tasks.map((t) => t.title).join() === 'Entregar informe' && (await store.read()).facts.length === 1 && (await store.read()).settings.personality === 'stark' && (await study.read()).subjects.some((s) => s.name === 'Cálculo'), res.text);
  const auto = (await api('GET', '/backup')).json.backups.find((b) => b.auto);
  r.ok('antes de restaurar guardo una copia automatica', auto && auto.name === res.json.safety && auto.counts.tasks === 1);
  await api('POST', '/backup/restore', { body: { name: auto.name } });
  r.ok('se puede deshacer la restauracion', (await planner.read()).tasks[0].title === 'Nueva');

  // ---- Importar un archivo ----
  const old = JSON.parse(JSON.stringify(file));
  old.data.planner.reminders[0].at = '2020-01-01T10:00:00.000Z';
  old.data.planner.tasks.push({ title: '' }, null, 'x', { title: 'Con id malo', id: '../../etc' });
  old.data.memory.conversation = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'texto '.repeat(900), at: file.createdAt }));
  res = await api('POST', '/backup/import', { body: { backup: old } });
  now = await planner.read();
  r.ok('importa un archivo de mas de 16 KB', res.status === 200 && now.tasks.length === 2, res.text);
  r.ok('limpia lo invalido y no deja sonar recordatorios pasados', /^[0-9a-f-]{36}$/.test(now.tasks[1].id) && now.reminders[0].fired === true);
  const before = JSON.stringify(await planner.read());
  const bad = {
    'otra app': { ...file, app: 'X' }, 'otra version': { ...file, version: 2 }, 'clave extra': { ...file, x: 1 }, 'sin datos': { ...file, data: {} }, 'parte ajena': { ...file, data: { ...file.data, env: {} } }, 'parte que es lista': { ...file, data: { ...file.data, study: [] } }, 'fecha mala': { ...file, createdAt: 'ayer' }, 'texto': 'hola', nulo: null,
  };
  for (const [k, backup] of Object.entries(bad)) r.ok('rechaza importar: ' + k, (await api('POST', '/backup/import', { body: { backup } })).status === 400);
  r.ok('__proto__ no contamina', (await api('POST', '/backup/import', { raw: '{"backup":{"__proto__":{"app":"JONY"},"app":"JONY"}}' })).status === 400 && {}.app === undefined);
  r.ok('lo rechazado no cambia nada', JSON.stringify(await planner.read()) === before);
  r.ok('archivo gigante = 413', (await api('POST', '/backup/import', { body: { backup: 'x'.repeat(7 * 1024 * 1024) } })).status === 413);
  r.ok('las demas rutas siguen con 16 KB', (await api('POST', '/tasks', { body: { title: 'x'.repeat(20000) } })).status === 413 && (await api('POST', '/backup/restore', { body: { name: 'x'.repeat(20000) } })).status === 413);

  // ---- Nombres y seguridad ----
  for (const n of ['..%2f..%2fpackage.json', '..%2Fm.json', 'm.json', 'jony-20260101-000000-000.json', '%00']) { res = await api('GET', '/backup/' + n); r.ok('no lee archivos ajenos: ' + n, res.status >= 400 && res.status < 500, res.status); }
  r.ok('restaurar con nombre ajeno', (await api('POST', '/backup/restore', { body: { name: '../m.json' } })).status === 404 && (await api('POST', '/backup/restore', { body: { name: 5 } })).status === 400 && (await api('POST', '/backup/restore', { body: { name, x: 1 } })).status === 400);
  for (const p of ['/backup', '/backup/restore', '/backup/import']) r.ok('origen ajeno bloqueado en ' + p, (await api('POST', p, { body: {}, origin: 'http://evil.example.com' })).status === 403 && (await api('POST', p, { body: {}, origin: null })).status === 403);

  // ---- Danados y limite de cantidad ----
  fs.writeFileSync(path.join(dir, 'jony-20250101-000000-000.json'), '{roto');
  res = await api('GET', '/backup/jony-20250101-000000-000.json');
  r.ok('respaldo danado: aviso, y la lista sigue', res.status === 400 && /dañado/.test(res.json.error) && (await api('GET', '/backup')).json.backups.length > 0);
  await Promise.all(Array.from({ length: MAX_FILES + 3 }, () => api('POST', '/backup', { body: {} })));
  const names = fs.readdirSync(dir);
  r.ok('guarda como maximo ' + MAX_FILES + ', aunque lleguen juntos', names.length === MAX_FILES && !names.includes('jony-20250101-000000-000.json'), names.length);
  r.ok('la carpeta de respaldos no se sirve', (await call(server.address().port, 'GET', '/data/respaldos/' + names[0])).status === 404);

  // ---- Si falla a medias, vuelve a como estaba ----
  const good = JSON.stringify((await planner.read()).tasks);
  const real = study.replace.bind(study);
  let once = true;
  study.replace = (x) => { if (once) { once = false; return Promise.reject(new Error('disco lleno')); } return real(x); };
  const quiet = console.error; console.error = () => {};
  res = await api('POST', '/backup/import', { body: { backup: file } });
  console.error = quiet;
  r.ok('fallo a medias: error y datos intactos', res.status === 500 && JSON.stringify((await planner.read()).tasks) === good, res.status);

  await new Promise((d) => server.close(d));
  fs.rmSync(tmp, { recursive: true, force: true });
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
