'use strict';
// Herramientas sin pantalla: calculadora, numeros hablados, conversor, pomodoro, diapositivas y gestos.
const { makeReporter } = require('../helpers/harness');
const { loadModule } = require('../helpers/esm');

const r = makeReporter('unit/tools-logic');

(async () => {
  const { speechToExpression, wordsToNumbers } = await loadModule('js/tools/calc/words.js');
  const { calculate } = await loadModule('js/tools/calc/parser.js');
  const C = await loadModule('js/tools/convert.js');
  const P = await loadModule('js/tools/pomodoro-logic.js');
  const S = await loadModule('js/present/slides.js');
  const G = await loadModule('js/gestures/detector.js');

  // ---- Calculadora ----
  const calc = (t, o) => { try { return calculate(speechToExpression(t), o).value; } catch (e) { return e.name === 'CalcError' ? e.message : 'ERROR ' + e; } };
  const eq = (t, want, o) => { const got = calc(t, o); r.ok('«' + t + '» = ' + want, got === want, got); };
  eq('cuánto es 5 por 8 más 3', 43); eq('¿Cuánto es 15 por ciento de 80?', 12); eq('200 + 10%', 220); eq('200 - 10%', 180); eq('raíz cuadrada de 81 más 3 por 2', 15);
  eq('dos mil quinientos treinta y dos más uno', 2533); eq('3 mil más 200', 3200); eq('2 elevado a la 10', 1024); eq('5 al cuadrado', 25); eq('-3^2', -9); eq('2^3^2', 512); eq('2^-1', 0.5);
  eq('seno de 30 grados', 0.5); eq('sin(30°)', 0.5); eq('factorial de 5', 120); eq('5!', 120); eq('2(3+4)', 14); eq('(1+2)(3+4)', 21); eq('0,1 + 0,2', 0.3); eq('1.234,56 + 1', 1235.56); eq('10 dividido para 4', 2.5); eq('7 menos 10', -3); eq('eso por 2', 84, { ans: 42 }); eq('8 / 2 / 2', 2); eq('10 - 4 - 3', 3); eq('logaritmo de 1000', 3); eq('raíz cúbica de 27', 3); eq('cero coma cinco por 4', 2);
  for (const [t, re] of [['10 entre 0', /entre cero/], ['(2+3', /cerrar/], ['2+3)', /Sobra/], ['2 3', /Falta un signo/], ['raíz de -4', /negativo/], ['2 +', /incompleta/], ['171!', /demasiado grande/], ['2,5!', /enteros/], ['9^9^9', /demasiado grande/], ['cuánto es la vida', /No conozco/], ['constructor + 1', /No conozco/], ['1,2,3.4.5', /número/], ['('.repeat(80) + '1' + ')'.repeat(80), /demasiados/], ['1+'.repeat(200) + '1', /larga/], ['2 ; alert(1)', /No (?:entiendo|conozco)/]]) { const got = calc(t); r.ok('aviso claro: ' + t.slice(0, 20), re.test(got), got); }
  r.ok('numeros hablados', wordsToNumbers('un millón doscientos mil cuatro') === '1200004' && wordsToNumbers('cinco tres') === '5 3' && wordsToNumbers('noventa y nueve') === '99' && wordsToNumbers('pan y uno') === 'pan y 1', wordsToNumbers('un millón doscientos mil cuatro'));

  // ---- Conversor ----
  const conv = (t) => { const p = C.parseConversion(t); return p && (p.kind === 'unit' ? C.convert(p.value, p.group, p.from, p.to) : p.kind === 'base' ? C.convertBase(p.value, p.from, p.to) : p.kind); };
  for (const [t, want] of [['convierte 5 millas a kilómetros', 8.04672], ['cuántos metros son 3 pies', 0.9144], ['32 grados fahrenheit a celsius', 0], ['menos 40 celsius a fahrenheit', -40], ['cien libras en kilos', 45.359237], ['cuántos gramos tiene una libra', 453.59237], ['90 km/h a m/s', 25], ['2 gigas en megabytes', 2000], ['1 gibibyte a mebibytes', 1024], ['3 galones a onzas', 384], ['2,5 metros cuadrados a centímetros cuadrados', 25000], ['255 a binario', '11111111'], ['FF de hexadecimal a decimal', '255'], ['1010 binario a hexadecimal', 'A'], ['5 kilos a metros', 'mismatch'], ['5 más 3', null], ['pasa la clase a mañana', null], ['voy a casa en 5 minutos', null]]) { const got = conv(t); r.ok('convierte: ' + t, got === want, got); }
  r.ok('bases: enteros enormes exactos y digitos ajenos rechazados', C.convertBase('9007199254740993', 10, 2) === (9007199254740993n).toString(2) && C.convertBase('102', 2, 10) === null && C.convertBase('-5', 10, 2) === null);
  r.ok('por debajo del cero absoluto no existe', Number.isNaN(C.convert(-300, 'temperatura', 'c', 'k')));
  let round = true;
  for (const [g, { units }] of Object.entries(C.GROUPS)) for (const a of Object.keys(units)) for (const b of Object.keys(units)) round = round && Math.abs(C.convert(C.convert(7, g, a, b), g, b, a) - 7) < 1e-6;
  r.ok('ida y vuelta en todas las unidades', round);

  // ---- Pomodoro ----
  const M = 60000;
  let s = P.start({ work: 25, short: 5, long: 15, rounds: 2 }, 0);
  r.ok('arranca con 25 minutos', P.remaining(s, 0) === 25 * M && P.remaining(s, 10 * M) === 15 * M && Math.abs(P.progress(s, 5 * M) - 0.2) < 1e-9);
  s = P.resume(P.pause(s, 10 * M), 100 * M);
  r.ok('la pausa no gasta tiempo', P.remaining(s, 101 * M) === 14 * M);
  const seq = [];
  for (let i = 0; i < 4; i++) { s = P.advance(s, 0); seq.push(s.phase + s.round); }
  r.ok('orden de fases', seq.join() === 'short1,work2,long2,work1' && s.done === 2, seq.join());
  r.ok('saltar no cuenta como bloque', P.advance(P.start({}, 0), 0, { counted: false }).done === 0);
  r.ok('restaura lo guardado', P.remaining(P.restore(JSON.parse(JSON.stringify(P.start({}, 0))), 5 * M).state, 5 * M) === 20 * M);
  const late = P.restore(P.start({}, 0), 60 * M);
  r.ok('si termino con JONY cerrado, queda en pausa', late.missed && late.state.status === 'paused' && late.state.phase === 'short' && late.state.done === 1);
  r.ok('datos guardados absurdos', P.restore({ phase: 'x' }, 0).state.status === 'idle' && P.restore(null, 0).state.status === 'idle' && P.remaining(P.restore({ phase: 'work', status: 'running', endsAt: 1e15 }, 0).state, 0) === 25 * M && P.cleanSettings({ work: 9999, short: '3', rounds: -1 }).work === 25);

  // ---- Diapositivas ----
  const long = 'Esta es una frase de prueba con varias palabras. '.repeat(30).trim();
  const slides = S.fromBlocks([{ type: 'h1', text: 'Uno' }, { type: 'p', text: long }, { type: 'bullet', text: 'x' }, { type: 'h1', text: 'Dos' }, { type: 'h2', text: 'Sub' }], { title: 'T' });
  const words = slides.flatMap((x) => x.items.map((i) => i.text)).join(' ');
  r.ok('diapositivas: portada, reparto y nada perdido', slides[0].kind === 'cover' && slides.at(-1).title === 'Dos' && slides.every((x) => x.items.length <= 6) && words === long + ' x Sub', slides.length);
  r.ok('un documento vacio no tiene diapositivas', S.fromBlocks([]).length === 0);
  const pf = S.fromPortfolio(require('../../backend/data/portfolio.json'));
  r.ok('portafolio: portada y habilidades, sin secciones vacias ni textos de ejemplo', pf[0].kind === 'cover' && pf.some((x) => x.title === 'Habilidades') && !pf.some((x) => /Proyectos|Sobre/.test(x.title) || x.items.some((i) => /Escribe aquí/.test(i.text))));

  // ---- Gestos con cuadros dibujados ----
  const noise = (() => { let k = 7; return () => { k = (k * 1103515245 + 12345) % 2147483648; return (k % 11) - 5; }; })();
  const frame = (hand, base = 110) => { const g = new Uint8Array(G.WIDTH * G.HEIGHT); for (let i = 0; i < g.length; i++) { const x = i % G.WIDTH; const y = Math.floor(i / G.WIDTH); g[i] = Math.max(0, base + noise() + (hand && Math.abs(x - hand[0]) < 4 && Math.abs(y - hand[1]) < 5 ? 90 : 0)); } return g; };
  const play = (hands, base) => { const d = G.createDetector(); const got = []; let t = 0; const feed = (f) => { const x = d(f, t); if (x) got.push(x); t += 50; }; for (let i = 0; i < 10; i++) feed(frame(null)); for (const h of hands) feed(typeof h === 'number' ? frame(null, h) : frame(h, base)); for (let i = 0; i < 12; i++) feed(frame(null)); return got.join(); };
  const line = (a, b, n = 10) => Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)]);
  r.ok('deslizar: la camara ve al reves', play(line([4, 12], [28, 12])) === 'left' && play(line([28, 12], [4, 12])) === 'right', play(line([4, 12], [28, 12])) + '/' + play(line([28, 12], [4, 12])));
  r.ok('subir y bajar', play(line([16, 20], [16, 4])) === 'up' && play(line([16, 4], [16, 20])) === 'down', play(line([16, 20], [16, 4])));
  r.ok('la mano que vuelve no es otro gesto', play([...line([4, 12], [28, 12]), ...Array(6).fill(null), ...line([28, 12], [4, 12])]) === 'left', play([...line([4, 12], [28, 12]), ...Array(6).fill(null), ...line([28, 12], [4, 12])]));
  r.ok('agitar, moverse poco, diagonal o quieto: nada', play([...line([10, 12], [20, 12], 4), ...line([20, 12], [10, 12], 4), ...line([10, 12], [20, 12], 4), ...line([20, 12], [10, 12], 4)]) === '' && play(line([14, 12], [18, 12])) === '' && play(line([6, 3], [26, 20])) === '' && play(Array(30).fill(null)) === '', play(line([6, 3], [26, 20])));
  r.ok('muy lento no cuenta', play(line([4, 12], [28, 12], 60)) === '', play(line([4, 12], [28, 12], 60)));
  r.ok('tapar la camara, una sola vez y sin gesto falso al destapar', play(Array(20).fill(8)) === 'cover', play(Array(20).fill(8)));
  r.ok('una sombra corta o encender la luz: nada', play(Array(5).fill(8)) === '' && play(Array(10).fill(200)) === '');
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
