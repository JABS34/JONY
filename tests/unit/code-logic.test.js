'use strict';
// Codigo y diagramas sin pantalla: revision rapida, pasos -> grafo, colocacion y validacion de la IA.
const { makeReporter } = require('../helpers/harness');
const { loadModule } = require('../helpers/esm');
const { validateDiagram } = require('../../backend/code/service');

const r = makeReporter('unit/code-logic');

(async () => {
  const { checkCode, detectLanguage } = await loadModule('js/code/local-check.js');
  const { parseReply, spokenReply } = await loadModule('js/code/reply.js');
  const { parseSteps } = await loadModule('js/code/diagram/parse.js');
  const { layout } = await loadModule('js/code/diagram/layout.js');

  // ---- Lenguaje ----
  const samples = {
    Python: 'def suma(a, b):\n    return a + b', JavaScript: 'const x = 1;\nconsole.log(x);', Java: 'public class A { public static void main(String[] a) { System.out.println(1); } }',
    'C#': 'using System;\nConsole.WriteLine("a");', 'C++': '#include <iostream>\nint main() { std::cout << 1; }', PHP: '<?php $a = 1; ?>', SQL: 'SELECT * FROM alumnos WHERE id = 1', HTML: '<!doctype html><html></html>', CSS: 'a { color: red; }', TypeScript: 'interface A { b: string }',
  };
  for (const [lang, code] of Object.entries(samples)) r.ok('detecta ' + lang, detectLanguage(code) === lang, detectLanguage(code));
  for (const [lang, code] of Object.entries(samples)) r.ok('codigo sano de ' + lang + ': sin falsas alarmas', !checkCode(code).issues.length, JSON.stringify(checkCode(code).issues));

  // ---- Descuidos ----
  const has = (code, re, lang) => checkCode(code, lang).issues.some((i) => re.test('L' + i.line + ' ' + i.text));
  r.ok('llave sin cerrar', has('function a() {\n  return [1, 2];\n', /L1 .*nunca se cierra/, 'JavaScript'));
  r.ok('cierre cruzado', has('foo(\n [1, 2)\n', /L2 .*Se esperaba «]»/, 'JavaScript'));
  r.ok('comilla sin cerrar', has('x = "hola\ny = 2', /L1 Comilla/, 'Python'));
  r.ok('cierres dentro de textos y comentarios no cuentan', !checkCode('const a = "}"; // )\n/* ] */\nconst b = `(${a}`;', 'JavaScript').issues.length);
  r.ok('asignar dentro de un if', has('if (x = 5) { y(); }', /asigna/, 'Java') && !has('if (x == 5) { y(); }', /asigna/, 'Java'));
  r.ok('riesgos: eval, XSS, SQL e inyeccion de claves', has('const a = eval(b);', /seguridad/, 'JavaScript') && has('n.innerHTML = b;', /XSS/, 'JavaScript') && has('q = "SELECT * FROM a WHERE id=" + x', /SQL/, 'Python') && has('api_key = "abcd1234"', /\.env/, 'Python'));
  r.ok('Python: dos puntos y mezcla de sangrias', has('if x > 3\n    print(x)', /L1 .*«:»/, 'Python') && has('def a():\n\treturn 1\ndef b():\n    return 2', /tabuladores/, 'Python') && !has('y = [\n  1 if a else 2\n]', /«:»/, 'Python'));

  r.ok('Python sin dos puntos: igual lo reconoce', has('def suma(a, b)\n    return a + b', /L1 .*«:»/));

  // ---- Respuesta de la IA ----
  const parts = parseReply('Idea.\n- Uno\n```js\nconst a = 1;\n\nb();\n```\nFin.\n```\nsin cerrar');
  r.ok('separa texto y codigo', parts.map((p) => p.type).join() === 'p,bullet,code,p,code' && parts[2].text === 'const a = 1;\n\nb();' && spokenReply('Hola\n```\nx\n```') === 'Hola');

  // ---- Pasos -> grafo ----
  const show = (g) => g.edges.map((e) => g.nodes.find((n) => n.id === e.from).text + (e.label ? '[' + e.label + ']' : '') + '>' + g.nodes.find((n) => n.id === e.to).text).join(' | ');
  const g = parseSteps('1. Pedir clave\n2. ¿Es correcta? sí: Entrar; no: Pedir clave\n3. Entrar');
  r.ok('decision con bucle y rama a un paso existente', /Es correcta\?\[No\]>Pedir clave/.test(show(g)) && /\[Sí\]>Entrar/.test(show(g)) && /Entrar>Fin/.test(show(g)), show(g));
  r.ok('dictado en una linea', parseSteps('pedir datos, validar, luego guardar y finalmente avisar').nodes.length === 6, show(parseSteps('pedir datos, validar, luego guardar y finalmente avisar')));
  for (const bad of ['', 'un solo paso', Array.from({ length: 40 }, (_, i) => 'paso ' + i).join('\n')]) { let msg = ''; try { parseSteps(bad); } catch (e) { msg = e.name; } r.ok('pasos no validos: aviso (' + bad.slice(0, 8) + ')', msg === 'DiagramError'); }

  // ---- Colocacion: nada se pisa ----
  const graphs = [g, parseSteps('Leer n\n¿n es par? sí: Mostrar par; no: Mostrar impar\n¿Otro número? sí: Leer n; no: fin'), parseSteps(Array.from({ length: 20 }, (_, i) => 'Paso número ' + i + ' con un texto bastante largo para partir').join('\n'))];
  for (const [i, x] of graphs.entries()) {
    const p = layout(x);
    const clash = p.nodes.some((a) => p.nodes.some((b) => a !== b && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2));
    const inside = p.nodes.every((n) => n.x - n.w / 2 >= 0 && n.x + n.w / 2 <= p.width && n.y + n.h / 2 <= p.height) && p.edges.every((e) => e.points.every(([a, b]) => a >= 0 && a <= p.width && b >= 0 && b <= p.height));
    r.ok('diagrama ' + (i + 1) + ': sin nodos encimados y dentro del lienzo', !clash && inside);
  }

  // ---- Diagrama de la IA ----
  const n = (id, type, text = 'T') => ({ id, type, text });
  const ok = { title: 'D', nodes: [n('a', 'start'), n('b', 'process'), n('c', 'end')], edges: [{ from: 'a', to: 'b', label: '' }, { from: 'b', to: 'c' }] };
  r.ok('diagrama de la IA valido', validateDiagram(ok).nodes.length === 3);
  const bad = {
    'dos inicios': { ...ok, nodes: [n('a', 'start'), n('b', 'start'), n('c', 'end')] }, 'nodo suelto': { ...ok, nodes: [...ok.nodes, n('d', 'process')] }, 'flecha a la nada': { ...ok, edges: [...ok.edges, { from: 'b', to: 'z' }] },
    'id repetido': { ...ok, nodes: [...ok.nodes, n('a', 'process')] }, 'tipo raro': { ...ok, nodes: [n('a', 'start'), n('b', 'script'), n('c', 'end')] }, 'clave extra': { ...ok, onload: 'x' }, 'id con simbolos': { ...ok, nodes: [n('a', 'start'), n('b"', 'process'), n('c', 'end')] },
  };
  for (const [name, x] of Object.entries(bad)) r.ok('diagrama de la IA rechazado: ' + name, validateDiagram(x) === null);
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
