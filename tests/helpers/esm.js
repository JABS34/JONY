'use strict';
// Carga un modulo del frontend (ESM) en Node para probarlo solo. Vale para modulos sin pantalla al importarse.
const path = require('path');
const esbuild = require('esbuild');

const FRONT = path.resolve(__dirname, '../../frontend');

async function loadModule(relative) {
  const { outputFiles } = esbuild.buildSync({ entryPoints: [path.join(FRONT, relative)], bundle: true, format: 'cjs', write: false, target: 'es2020', external: ['/vendor/*'] });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require);
  return module.exports;
}

module.exports = { loadModule };
