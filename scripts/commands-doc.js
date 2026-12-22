'use strict';
// Escribe en el README la lista de comandos, sacada del registro real de ordenes.
// Uso: npm run comandos   (npm test avisa si la lista del README quedo vieja)
const fs = require('fs');
const path = require('path');

const README = path.resolve(__dirname, '../README.md');
const START = '<!-- comandos: esta lista se genera con «npm run comandos» -->';
const END = '<!-- fin de los comandos -->';

function render(intents) {
  const groups = new Map();
  for (const i of intents) groups.set(i.group, [...(groups.get(i.group) || []), i]);
  const names = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'es'));
  return names.map((name) => '### ' + name + '\n| Para… | Di o escribe… |\n|---|---|\n' +
    groups.get(name).sort((a, b) => a.title.localeCompare(b.title, 'es')).map((i) => '| ' + i.title + ' | ' + i.examples.map((e) => '«' + e + '»').join(', ') + ' |').join('\n')).join('\n\n');
}

function withList(readme, intents) {
  const a = readme.indexOf(START);
  const b = readme.indexOf(END);
  if (a < 0 || b < a) throw new Error('El README no tiene las marcas de la lista de comandos.');
  return readme.slice(0, a + START.length) + '\n' + render(intents) + '\n' + readme.slice(b);
}

if (require.main === module) {
  (async () => {
    const { openPage } = require('../tests/helpers/harness');
    const p = await openPage({});
    const intents = p.w.__INTENTS__.listIntents();
    await p.close();
    fs.writeFileSync(README, withList(fs.readFileSync(README, 'utf8'), intents));
    console.log('README actualizado: ' + intents.length + ' comandos.');
    process.exit(0);
  })().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { withList, README };
