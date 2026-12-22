'use strict';
const path = require('path');
const Module = require('module');
const esbuild = require('esbuild');
const { makeReporter } = require('../helpers/harness');

function loadEsm(file) {
  const code = esbuild.buildSync({ entryPoints: [file], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
  const m = new Module(file);
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(code, file);
  return m.exports;
}

const { extractCommand } = loadEsm(path.resolve(__dirname, '../../frontend/js/voice/wake.js'));
const r = makeReporter('wake.js');

const cases = [
  ['Oye JONY abre el portafolio', true, 'abre el portafolio'],
  ['oye Johnny, qué hora es', true, 'qué hora es'],
  ['Oye Yoni ¿qué día es hoy?', true, 'qué día es hoy?'],
  ['hey jony ayuda', true, 'ayuda'],
  ['Oye JONY', true, ''],
  ['jony silencio', true, 'silencio'],
  ['Hola Jonny', true, ''],
  ['OYE JONNY: modo concentración', true, 'modo concentración'],
  ['ey joni muéstrame mis proyectos', true, 'muéstrame mis proyectos'],
  ['qué buen día hace hoy', false, 'qué buen día hace hoy'],
  ['mi amigo Johnny llegó tarde', false, 'mi amigo Johnny llegó tarde'],
  ['oye amigo abre la puerta', false, 'oye amigo abre la puerta'],
  ['', false, ''],
];
for (const [input, woke, command] of cases) {
  const got = extractCommand(input);
  r.ok('«' + input + '»', got.woke === woke && got.command === command, JSON.stringify(got));
}
r.ok('entrada no textual no rompe', extractCommand(undefined).woke === false && extractCommand(null).woke === false);
r.finish();
