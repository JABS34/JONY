'use strict';
// Ejecuta todas las pruebas de tests/ una tras otra. Uso: npm run test (o node tests/run-all.js)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const files = [];
for (const dir of ['unit', 'integration', 'runtime']) {
  const full = path.join(__dirname, dir);
  if (!fs.existsSync(full)) continue;
  for (const f of fs.readdirSync(full).sort()) if (f.endsWith('.test.js')) files.push(path.join(full, f));
}

let failed = 0;
for (const file of files) {
  console.log('== ' + path.relative(path.join(__dirname, '..'), file));
  const r = spawnSync(process.execPath, [file], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
if (failed) {
  console.error('Fallaron ' + failed + ' archivo(s) de pruebas.');
  process.exit(1);
}
console.log('Todas las pruebas pasaron (' + files.length + ' archivos).');
