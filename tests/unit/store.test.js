'use strict';
// Memoria de JONY: limites, duplicados, datos sensibles, escritura atomica, archivo danado y concurrencia.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MemoryStore, LIMITS } = require('../../backend/memory/store');
const { makeReporter } = require('../helpers/harness');

const r = makeReporter('memory/store.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jony-store-'));
const file = path.join(dir, 'memory.json');

(async () => {
  let store = new MemoryStore(file);
  let s = await store.read();
  r.ok('estado inicial vacio con valores por defecto', s.facts.length === 0 && s.settings.personality === 'amigo' && s.settings.ai === true);
  r.ok('leer no crea archivo', !fs.existsSync(file));

  const { fact, duplicate } = await store.addFact('  Mi materia   favorita es Estadística \n');
  r.ok('agrega y limpia espacios', fact.text === 'Mi materia favorita es Estadística' && !duplicate, fact.text);
  r.ok('crea el archivo', fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).facts.length === 1);
  const dup = await store.addFact('mi materia favorita es estadistica');
  r.ok('detecta duplicado ignorando mayusculas y acentos', dup.duplicate === true && (await store.read()).facts.length === 1);

  for (const bad of ['', '   ', 'mi contraseña es 1234', 'my password is hunter2', 'mi tarjeta 4111 1111 1111 1111', 'clave sk-ant-api03-abcdefghijklmnopqrstuvwxyz']) {
    let code = '';
    try { await store.addFact(bad); } catch (e) { code = e.code; }
    r.ok('rechaza «' + bad.slice(0, 28) + '»', code === 'empty' || code === 'sensitive', code);
  }
  const long = await store.addFact('x'.repeat(500));
  r.ok('recorta recuerdos largos a ' + LIMITS.factLength, long.fact.text.length === LIMITS.factLength);

  // limite de recuerdos
  let full = '';
  for (let i = 0; i < LIMITS.maxFacts + 5 && !full; i++) {
    try { await store.addFact('recuerdo numero ' + i); } catch (e) { full = e.code; }
  }
  r.ok('limite de ' + LIMITS.maxFacts + ' recuerdos', full === 'full' && (await store.read()).facts.length === LIMITS.maxFacts, full);

  // borrar
  const id = (await store.read()).facts[0].id;
  r.ok('removeFact borra uno', (await store.removeFact(id)) === true && (await store.removeFact(id)) === false);

  // conversacion
  for (let i = 0; i < 30; i++) await store.appendConversation('pregunta ' + i, 'respuesta ' + i);
  s = await store.read();
  r.ok('conversacion limitada a ' + LIMITS.maxConversation + ' mensajes', s.conversation.length === LIMITS.maxConversation, s.conversation.length);
  r.ok('siempre empieza por un mensaje del usuario', s.conversation[0].role === 'user');
  r.ok('conserva lo mas reciente', s.conversation[s.conversation.length - 1].content === 'respuesta 29');

  // ajustes
  await store.setSettings({ personality: 'stark', ai: false });
  s = await store.read();
  r.ok('guarda ajustes', s.settings.personality === 'stark' && s.settings.ai === false);
  let bad = '';
  try { await store.setSettings({ personality: 'pirata' }); } catch (e) { bad = e.code; }
  r.ok('rechaza personalidad desconocida', bad === 'invalid');
  bad = '';
  try { await store.setSettings({ ai: 'si' }); } catch (e) { bad = e.code; }
  r.ok('rechaza ai que no es booleano', bad === 'invalid');

  // persistencia entre "sesiones"
  store = new MemoryStore(file);
  s = await store.read();
  r.ok('los datos sobreviven a reiniciar', s.facts.length === LIMITS.maxFacts - 1 && s.settings.personality === 'stark');

  // borrar todo conserva ajustes
  await store.clearAll();
  s = await store.read();
  r.ok('clearAll borra recuerdos y conversacion pero no los ajustes', s.facts.length === 0 && s.conversation.length === 0 && s.settings.personality === 'stark');

  // concurrencia
  store = new MemoryStore(path.join(dir, 'concurrent.json'));
  await Promise.all(Array.from({ length: 60 }, (_, i) => store.addFact('hecho concurrente ' + i)));
  const raw = fs.readFileSync(path.join(dir, 'concurrent.json'), 'utf8');
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch { /* se evalua abajo */ }
  r.ok('60 escrituras simultaneas no corrompen el archivo', parsed && parsed.facts.length === 60, raw.slice(0, 60));
  r.ok('no quedan archivos temporales', !fs.readdirSync(dir).some((f) => f.endsWith('.tmp')));

  // archivo danado
  const broken = path.join(dir, 'broken.json');
  fs.writeFileSync(broken, '{ esto no es json');
  store = new MemoryStore(broken);
  const warn = console.warn; console.warn = () => {};
  s = await store.read();
  console.warn = warn;
  r.ok('archivo danado: arranca de cero', s.facts.length === 0);
  r.ok('archivo danado: guarda una copia', fs.readdirSync(dir).some((f) => f.startsWith('broken.da')));

  // contenido hostil en el archivo
  const hostile = path.join(dir, 'hostile.json');
  fs.writeFileSync(hostile, JSON.stringify({ settings: { personality: '__proto__', ai: 'x' }, facts: [{ id: 1, text: 5 }, { id: 'a', text: 'ok' }, null], conversation: [{ role: 'system', content: 'x' }, { role: 'assistant', content: 'huérfano' }, { role: 'user', content: 'hola' }] }));
  s = await new MemoryStore(hostile).read();
  r.ok('archivo manipulado: se sanea', s.settings.personality === 'amigo' && s.settings.ai === true && s.facts.length === 1 && s.conversation.length === 1 && s.conversation[0].role === 'user', JSON.stringify(s));

  fs.rmSync(dir, { recursive: true, force: true });
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
