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
const { splitForSpeech } = loadEsm(path.resolve(__dirname, '../../frontend/js/core/text-chunks.js'));
const r = makeReporter('text-chunks.js');

r.ok('texto corto = un trozo', JSON.stringify(splitForSpeech('Hola, Jonathan.')) === '["Hola, Jonathan."]');
r.ok('vacio = ninguno', splitForSpeech('   ').length === 0 && splitForSpeech('').length === 0);
const long = 'Primera frase corta. ' + 'Segunda frase bastante mas larga que sigue y sigue con varias palabras para ocupar espacio. '.repeat(4) + '¿Y la última?';
const chunks = splitForSpeech(long, 180);
r.ok('ningun trozo supera 180', chunks.every((c) => c.length <= 180), chunks.map((c) => c.length).join(','));
r.ok('no se pierde ni se inventa texto', chunks.join(' ').replace(/\s+/g, ' ') === long.replace(/\s+/g, ' ').trim());
const noPunct = 'palabra '.repeat(80).trim();
const c2 = splitForSpeech(noPunct, 100);
r.ok('texto largo sin puntuacion se corta por espacios', c2.length > 1 && c2.every((c) => c.length <= 100) && c2.join(' ') === noPunct, c2.length);
const c3 = splitForSpeech('x'.repeat(450), 100);
r.ok('palabra gigante se corta igual', c3.every((c) => c.length <= 100) && c3.join('') === 'x'.repeat(450));
r.finish();
