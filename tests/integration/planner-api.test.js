'use strict';
// API de la agenda: flujo completo, validacion estricta, seguridad (origen, tipo) y buscador.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../../backend/server');
const { makeReporter } = require('../helpers/harness');

const r = makeReporter('integration/planner-api');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jony-papi-'));

function call(port, method, urlPath, { body, headers = {}, origin, raw } = {}) {
  return new Promise((resolve, reject) => {
    const payload = raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined;
    const h = { Host: 'localhost:' + port, ...headers };
    if (origin !== null) h.Origin = origin === undefined ? 'http://localhost:' + port : origin;
    if (payload !== undefined) { if (!h['Content-Type']) h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(payload); }
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers: h }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* no JSON */ } resolve({ status: res.statusCode, text, json }); });
    });
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

(async () => {
  const server = createApp({ ai: { apiKey: '' }, memoryFile: path.join(tmp, 'm.json'), plannerFile: path.join(tmp, 'p.json'), studyFile: path.join(tmp, 's.json') }).listen(0, '127.0.0.1');
  await new Promise((res) => server.once('listening', res));
  const port = server.address().port;
  const api = (m, p, o) => call(port, m, '/api' + p, o);

  let res = await api('GET', '/planner');
  r.ok('agenda vacia al inicio', res.status === 200 && res.json.tasks.length === 0 && res.json.reminders.length === 0 && res.json.habits.length === 0);

  // ---- Tareas ----
  res = await api('POST', '/tasks', { body: { title: 'Entregar informe de redes', due: '2026-10-12', time: '17:00' } });
  const task = res.json && res.json.task;
  r.ok('crear tarea = 201', res.status === 201 && task.title === 'Entregar informe de redes' && task.due === '2026-10-12');
  res = await api('PUT', '/tasks/' + task.id, { body: { done: true } });
  r.ok('completar tarea', res.status === 200 && res.json.task.done === true);
  r.ok('tarea sin titulo = 400', (await api('POST', '/tasks', { body: { due: '2026-10-12' } })).status === 400);
  r.ok('tarea con clave desconocida = 400', (await api('POST', '/tasks', { body: { title: 'x', admin: true } })).status === 400);
  r.ok('tarea con fecha inexistente = 400', (await api('POST', '/tasks', { body: { title: 'x', due: '2026-02-31' } })).status === 400);
  r.ok('titulo que no es texto = 400', (await api('POST', '/tasks', { body: { title: { a: 1 } } })).status === 400);
  r.ok('cuerpo vacio en PUT = 400', (await api('PUT', '/tasks/' + task.id, { body: {} })).status === 400);
  r.ok('id mal formado = 400', (await api('PUT', '/tasks/../../etc', { body: { done: true } })).status >= 400);
  r.ok('id con inyeccion = 400', (await api('DELETE', '/tasks/' + encodeURIComponent("1' OR '1'='1"))).status === 400);
  r.ok('id inexistente = 404', (await api('PUT', '/tasks/00000000-0000-0000-0000-000000000000', { body: { done: true } })).status === 404);

  // ---- Recordatorios ----
  const at = new Date(Date.now() + 3600000).toISOString();
  res = await api('POST', '/reminders', { body: { text: 'Llamar a mamá', at } });
  const rem = res.json && res.json.reminder;
  r.ok('crear recordatorio = 201', res.status === 201 && rem.at === at && rem.fired === false);
  r.ok('marcar como sonado', (await api('PUT', '/reminders/' + rem.id, { body: { fired: true } })).json.reminder.fired === true);
  r.ok('recordatorio con fecha basura = 400', (await api('POST', '/reminders', { body: { text: 'x', at: 'manana' } })).status === 400);
  r.ok('recordatorio sin fecha = 400', (await api('POST', '/reminders', { body: { text: 'x' } })).status === 400);

  // ---- Habitos ----
  res = await api('POST', '/habits', { body: { name: 'Hacer ejercicio', goal: 4 } });
  const habit = res.json && res.json.habit;
  r.ok('crear habito = 201', res.status === 201 && habit.goal === 4);
  r.ok('habito repetido = 200 y duplicate', (await api('POST', '/habits', { body: { name: 'hacer ejercicio' } })).json.duplicate === true);
  res = await api('PUT', '/habits/' + habit.id + '/days', { body: { date: '2026-10-11', done: true } });
  r.ok('marcar dia de habito', res.status === 200 && res.json.habit.log.join() === '2026-10-11');
  r.ok('dia invalido = 400', (await api('PUT', '/habits/' + habit.id + '/days', { body: { date: '2026-99-99', done: true } })).status === 400);
  r.ok('done como texto = 400', (await api('PUT', '/habits/' + habit.id + '/days', { body: { date: '2026-10-11', done: 'true' } })).status === 400);

  // ---- Seguridad ----
  r.ok('sin Origin = 403', (await api('POST', '/tasks', { body: { title: 'x' }, origin: null })).status === 403);
  r.ok('Origin ajeno = 403', (await api('POST', '/tasks', { body: { title: 'x' }, origin: 'http://evil.example.com' })).status === 403);
  r.ok('Origin ajeno no puede borrar', (await api('DELETE', '/tasks/' + task.id, { origin: 'http://evil.example.com' })).status === 403);
  r.ok('tipo de contenido incorrecto = 415', (await api('POST', '/tasks', { raw: 'title=x', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status === 415);
  r.ok('JSON roto = 400', (await api('POST', '/tasks', { raw: '{"title":' })).status === 400);
  r.ok('cuerpo enorme = 413', (await api('POST', '/tasks', { body: { title: 'x'.repeat(40000) } })).status === 413);
  r.ok('Host falso = 421', (await call(port, 'GET', '/api/planner', { headers: { Host: 'evil.example.com' } })).status === 421);
  const state = (await api('GET', '/planner')).json;
  r.ok('los ataques no dejaron basura en la agenda', state.tasks.length === 1 && state.reminders.length === 1 && state.habits.length === 1, JSON.stringify(state).slice(0, 120));

  // ---- Buscador ----
  await api('POST', '/memory/facts', { body: { text: 'Mi examen de redes es el viernes' } });
  res = await api('GET', '/search?q=' + encodeURIComponent('REDES'));
  const types = res.json.results.map((x) => x.type).sort().join();
  r.ok('buscar "redes": encuentra tarea y nota', res.status === 200 && types === 'nota,tarea', types);
  res = await api('GET', '/search?q=' + encodeURIComponent('javascript'));
  r.ok('buscar encuentra el portafolio', res.json.results.some((x) => x.type === 'portafolio' && /JavaScript/.test(x.title)), res.text.slice(0, 120));
  res = await api('GET', '/search?q=' + encodeURIComponent('mamá'));
  r.ok('buscar ignora acentos', res.json.results.some((x) => x.type === 'recordatorio'));
  r.ok('busqueda de 1 letra = 400', (await api('GET', '/search?q=a')).status === 400);
  r.ok('busqueda sin texto = 400', (await api('GET', '/search')).status === 400);
  r.ok('busqueda de 101 caracteres = 400', (await api('GET', '/search?q=' + 'a'.repeat(101))).status === 400);
  res = await api('GET', '/search?q=' + encodeURIComponent('<script>alert(1)</script>'));
  r.ok('busqueda hostil: responde sin resultados ni errores', res.status === 200 && res.json.results.length === 0);
  r.ok('q repetido (arreglo) no rompe', (await api('GET', '/search?q=ab&q=cd')).status === 400);

  // ---- Borrados ----
  r.ok('borrar tarea = 204', (await api('DELETE', '/tasks/' + task.id)).status === 204);
  r.ok('borrar de nuevo = 404', (await api('DELETE', '/tasks/' + task.id)).status === 404);
  r.ok('borrar recordatorio = 204', (await api('DELETE', '/reminders/' + rem.id)).status === 204);
  r.ok('borrar habito = 204', (await api('DELETE', '/habits/' + habit.id)).status === 204);

  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
