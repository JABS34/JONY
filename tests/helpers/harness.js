'use strict';
// Arma la pagina real de JONY dentro de jsdom, con simulaciones de voz, microfono y servidor.
const fs = require('fs');
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');
const { JSDOM } = require('jsdom');
const { createApp } = require('../../backend/server');

const FRONT = path.resolve(__dirname, '../../frontend');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let bundleCache = null;
function bundle() {
  if (!bundleCache) {
    bundleCache = esbuild.buildSync({
      // La pagina real, mas una ventana al registro de ordenes solo para las pruebas.
      stdin: { contents: "import './main.js'; import * as intents from './core/intents.js'; window.__INTENTS__ = intents;", resolveDir: path.join(FRONT, 'js') },
      bundle: true, format: 'iife', write: false, target: 'es2020', external: ['/vendor/*'],
    }).outputFiles[0].text;
  }
  return bundleCache;
}

class FakeRecognition {
  constructor() { FakeRecognition.all.push(this); this.active = false; }
  start() {
    if (this.active) throw new Error('InvalidStateError');
    this.active = true;
    setTimeout(() => this.onstart && this.onstart(), 0);
  }
  abort() {
    if (!this.active) return;
    this.active = false;
    setTimeout(() => this.onend && this.onend(), 0);
  }
  stop() { this.abort(); }
  hear(text) {
    this.onresult({ resultIndex: 0, results: [{ isFinal: true, length: 1, 0: { transcript: text, confidence: 0.9 } }] });
  }
  fail(code) {
    this.onerror({ error: code });
    this.active = false;
    setTimeout(() => this.onend && this.onend(), 0);
  }
}
FakeRecognition.all = [];

function tempMemoryFile() {
  return path.join(os.tmpdir(), 'jony-test-' + process.pid + '-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.json');
}

// planner: datos iniciales de la agenda (objeto) para la prueba. Siempre se usa un archivo temporal:
// las pruebas nunca tocan backend/data/planner.json.
async function openPage({ reduced = true, serverUp = true, recognition = true, speechSupport = true, preset = {}, ai = { apiKey: '' }, memoryFile, planner, study } = {}) {
  const file = memoryFile || tempMemoryFile();
  const plannerFile = tempMemoryFile().replace('.json', '-planner.json');
  if (planner) fs.writeFileSync(plannerFile, JSON.stringify(planner));
  const studyFile = plannerFile.replace('-planner', '-study');
  if (study) fs.writeFileSync(studyFile, JSON.stringify(study));
  const app = createApp({ ai, memoryFile: file, plannerFile, studyFile });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = 'http://localhost:' + server.address().port + '/';
  const html = fs.readFileSync(path.join(FRONT, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: base, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const errors = [];
  w.addEventListener('error', (e) => errors.push(e.message));
  w.matchMedia = (q) => ({ matches: reduced && /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
  const origin = base.replace(/\/$/, '');
  w.fetch = (u, o = {}) => (serverUp
    ? fetch(new URL(u, base), { ...o, headers: { ...(o.headers || {}), Origin: origin } }) // el navegador real lo agrega solo
    : Promise.reject(new Error('offline')));
  w.HTMLCanvasElement.prototype.getContext = () => null; // sin WebGL ni canvas 2D
  w.TextDecoder = TextDecoder; // jsdom no los trae; el navegador real si
  w.TextEncoder = TextEncoder;
  for (const [k, v] of Object.entries(preset)) w.localStorage.setItem('jony:' + k, v);

  FakeRecognition.all = [];
  if (recognition) w.webkitSpeechRecognition = FakeRecognition;

  const spoken = [];
  const queue = [];
  const synth = { spoken, get current() { return queue[0] || null; } };
  if (speechSupport) {
    w.SpeechSynthesisUtterance = function (text) { this.text = text; };
    w.speechSynthesis = {
      getVoices: () => [],
      addEventListener() {},
      speak(u) { queue.push(u); spoken.push(u.text); },
      cancel() {
        const pending = queue.splice(0);
        for (const u of pending) if (!u.__ended && u.onerror) u.onerror({ error: 'canceled' });
      },
    };
    synth.start = () => { if (queue[0] && queue[0].onstart) queue[0].onstart(); };
    synth.end = () => { const u = queue.shift(); if (u) { u.__ended = true; if (u.onend) u.onend(); } };
    synth.endAll = () => { synth.start(); while (queue.length) synth.end(); };
  }

  w.eval(bundle());
  const t0 = Date.now();
  while (!w.__JONY_READY__ && Date.now() - t0 < 15000) await sleep(50);

  return {
    w, d: w.document, errors, synth, spoken, base, app, memoryFile: file, plannerFile,
    store: () => app.locals.store,
    planner: () => app.locals.planner,
    study: () => app.locals.study,
    recognizers: () => FakeRecognition.all,
    activeRecognizer: () => FakeRecognition.all.filter((r) => r.active).pop(),
    say: () => w.document.getElementById('jony-line').textContent,
    byId: (id) => w.document.getElementById(id),
    type: (text) => {
      const d = w.document;
      d.getElementById('cmd-input').value = text;
      d.getElementById('cmd-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    },
    close: async () => { w.close(); await new Promise((r) => server.close(r)); fs.rmSync(file, { force: true }); fs.rmSync(plannerFile, { force: true }); fs.rmSync(studyFile, { force: true }); fs.rmSync(plannerFile.replace('.json', '-respaldos'), { recursive: true, force: true }); },
  };
}

async function waitFor(cond, ms = 3000, step = 20) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (cond()) return true;
    await sleep(step);
  }
  return Boolean(cond());
}

function makeReporter(title) {
  const results = [];
  return {
    ok(name, cond, extra = '') { results.push([Boolean(cond), name + (cond ? '' : ' -> ' + extra)]); },
    finish() {
      const bad = results.filter((r) => !r[0]);
      for (const [c, n] of results) console.log((c ? '  ok    ' : '  FALLA ') + n);
      console.log('\n' + title + ': ' + (results.length - bad.length) + '/' + results.length + ' correctas\n');
      process.exit(bad.length ? 1 : 0);
    },
  };
}

module.exports = { openPage, makeReporter, sleep, waitFor };
