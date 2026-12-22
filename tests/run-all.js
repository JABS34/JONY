'use strict';
// Ejecuta todas las pruebas de tests/ (varias a la vez) y comprueba que ninguna toque backend/data.
// Uso: node tests/run-all.js [parte-del-nombre]   Ejemplo: node tests/run-all.js study
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const DATA = path.resolve(__dirname, '../backend/data');
const snapshot = () => fs.readdirSync(DATA).sort().map((f) => f + ':' + fs.statSync(path.join(DATA, f)).mtimeMs).join('|');

const filter = process.argv[2] || '';
const files = [];
for (const dir of ['unit', 'integration', 'runtime']) {
  const full = path.join(__dirname, dir);
  if (!fs.existsSync(full)) continue;
  for (const f of fs.readdirSync(full).sort()) if (f.endsWith('.test.js') && (dir + '/' + f).includes(filter)) files.push(path.join(full, f));
}

function run(file) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [file], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (out += c));
    child.on('close', (code) => resolve({ file, out, ok: code === 0 }));
  });
}

(async () => {
  const before = snapshot();
  const queue = files.slice();
  let failed = 0;
  // La mitad de los nucleos: algunas pruebas miden tiempos y no deben competir por el procesador.
  const workers = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));
  await Promise.all(Array.from({ length: workers }, async () => {
    while (queue.length) {
      const r = await run(queue.shift());
      console.log('== ' + path.relative(path.join(__dirname, '..'), r.file) + '\n' + r.out.trimEnd() + '\n');
      if (!r.ok) failed++;
    }
  }));
  if (!files.length) { console.error('No hay pruebas que coincidan con «' + filter + '».'); process.exit(1); }
  if (snapshot() !== before) { console.error('Una prueba escribió en backend/data: las pruebas deben usar archivos temporales.'); process.exit(1); }
  if (failed) { console.error('Fallaron ' + failed + ' archivo(s) de pruebas.'); process.exit(1); }
  console.log('Todas las pruebas pasaron (' + files.length + ' archivos).');
})();
