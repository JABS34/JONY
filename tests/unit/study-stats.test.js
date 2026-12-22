'use strict';
// Estadistica paso a paso: resultados contra valores conocidos y lectura de frases habladas.
const { makeReporter } = require('../helpers/harness');
const { loadModule } = require('../helpers/esm');

const r = makeReporter('unit/study-stats');
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const fails = (fn, re) => { try { fn(); return false; } catch (e) { return e.name === 'StatsError' && re.test(e.message); } };

(async () => {
  const N = await loadModule('js/study/stats/numbers.js');
  const D = await loadModule('js/study/stats/descriptive.js');
  const C = await loadModule('js/study/stats/counting.js');
  const P = await loadModule('js/study/stats/distributions.js');
  const A = await loadModule('js/study/stats/ask.js');

  // ---- Numeros ----
  r.ok('decimal con coma o punto', N.parseNumber('0,5') === 0.5 && N.parseNumber('0.5') === 0.5 && N.parseNumber('-3') === -3);
  r.ok('porcentaje', N.parseNumber('5%') === 0.05);
  r.ok('texto que no es numero = NaN', ['', 'abc', '1e5', '0x10', '1,2,3', 'Infinity'].every((t) => Number.isNaN(N.parseNumber(t))));
  const list = (t) => N.parseList(t).values.join('|');
  r.ok('listas: comas, espacios, punto y coma', list('4, 8, 6') === '4|8|6' && list('4,8,6') === '4|8|6' && list('4 8 6') === '4|8|6' && list('2,5; 3,5') === '2.5|3.5' && list('2,5 3,5') === '2.5|3.5', list('2,5; 3,5'));
  r.ok('listas: señala lo que no entiende', N.parseList('4, x, 6').bad.join() === 'x');
  r.ok('numeros hablados', /0\.5/.test(N.numbersInText('cero punto cinco')) && /\b32\b/.test(N.numbersInText('treinta y dos')) && /0\.05/.test(N.numbersInText('5 por ciento')));
  r.ok('formato con coma y sin ruido', N.fmt(0.1 + 0.2) === '0,3' && N.fmt(1234567) === '1 234 567' && N.fmt(0.00001234) === '1,234 × 10^-5', N.fmt(0.00001234));

  // ---- Descriptiva ----
  const d = D.describe([4, 8, 6, 5, 3, 2, 8, 9, 2, 5]);
  r.ok('media, mediana, rango', d.values.mean === 5.2 && d.values.median === 5 && d.values.range === 7);
  r.ok('varianza y desviacion muestral y poblacional', near(d.values.varS, 6.4) && near(d.values.varP, 5.76) && near(d.values.sdP, 2.4));
  r.ok('varias modas', d.values.modes.join() === '2,5,8');
  r.ok('cuartiles por mitades', d.values.q1 === 3 && d.values.q3 === 8);
  r.ok('sin moda si nada se repite', D.describe([1, 2, 3]).values.modes.length === 0 && D.describe([1, 1, 2, 2]).values.modes.length === 0);
  r.ok('todos iguales: moda unica y desviacion cero', D.describe([7, 7, 7]).values.modes.join() === '7' && D.describe([7, 7, 7]).values.sdS === 0);
  r.ok('un solo dato: error claro', fails(() => D.describe([5]), /dos datos/));
  r.ok('no altera los datos originales', (() => { const x = [3, 1, 2]; D.describe(x); return x.join() === '3,1,2'; })());

  // ---- Conteo ----
  r.ok('factorial: 0, 5 y 25 exacto', C.factorial(0).value === 1n && C.factorial(5).value === 120n && C.factorial(25).value === 15511210043330985984000000n);
  r.ok('permutaciones y combinaciones', C.permutations(10, 3).value === 720n && C.combinations(10, 3).value === 120n && C.combinations(52, 5).value === 2598960n);
  r.ok('bordes r=0 y r=n', C.permutations(5, 0).value === 1n && C.combinations(5, 0).value === 1n && C.combinations(5, 5).value === 1n && C.permutations(5, 5).value === 120n);
  r.ok('r mayor que n, negativos, decimales y gigantes: error', fails(() => C.combinations(3, 5), /mayor que n/) && fails(() => C.factorial(-1), /entero/) && fails(() => C.factorial(2.5), /entero/) && fails(() => C.factorial(100000), /máximo/));
  r.ok('factorial grande no se lee cifra por cifra', /aproximadamente/.test(C.factorial(100).spoken));
  r.ok('probabilidad simple con fraccion reducida', C.simpleProbability(3, 6).value === 0.5 && C.simpleProbability(3, 6).steps[1].text.includes('1 / 2'));
  r.ok('probabilidad imposible: error', fails(() => C.simpleProbability(7, 6), /favorables/) && fails(() => C.simpleProbability(0, 0), /cero/));

  // ---- Distribuciones ----
  r.ok('binomial exacta', near(P.binomial(10, 0.5, 3).value, 0.1171875));
  r.ok('binomial acumulada', near(P.binomial(10, 0.5, 3, 'atMost').value, 0.171875) && near(P.binomial(10, 0.5, 3, 'atLeast').value, 0.9453125));
  r.ok('binomial grande no desborda', near(P.binomial(500, 0.5, 250).value, 0.0356646, 1e-6));
  r.ok('binomial con p = 0 y p = 1', P.binomial(5, 0, 0).value === 1 && P.binomial(5, 1, 5).value === 1 && P.binomial(5, 1, 4).value === 0);
  r.ok('binomial invalida', fails(() => P.binomial(10, 1.5, 3), /entre 0 y 1/) && fails(() => P.binomial(10, 0.5, 11), /entre 0 y 10/));
  r.ok('tabla normal', near(P.phi(0), 0.5) && near(P.phi(1.96), 0.9750021048517795) && near(P.phi(-3), 0.0013498980316301) && near(P.phi(-6), 9.8658764503770e-10, 1e-20), P.phi(-3));
  r.ok('normal: menor, mayor y entre', near(P.normal(70, 10, 'less', 80).value, 0.8413447460685) && near(P.normal(70, 10, 'greater', 80).value, 0.1586552539314) && near(P.normal(70, 10, 'between', 80, 60).value, 0.6826894921371));
  r.ok('normal con desviacion cero: error', fails(() => P.normal(0, 0, 'less', 1), /mayor que cero/));
  r.ok('bayes', near(P.bayes(0.01, 0.99, 0.05).value, 1 / 6) && fails(() => P.bayes(0, 1, 0), /nunca ocurre/));
  r.ok('todos los resultados traen pasos y texto para la voz', [d, C.factorial(5), C.permutations(5, 2), C.combinations(5, 2), P.binomial(5, 0.2, 1), P.normal(0, 1, 'less', 1), P.bayes(0.1, 0.9, 0.2)].every((x) => x.steps.length >= 3 && x.spoken.length > 20 && x.result.length));

  // ---- Frases ----
  const ask = (t) => JSON.stringify(A.parseStats(t));
  r.ok('frase: media', ask('media de 4, 8 y 6') === '{"op":"descriptive","values":{"data":[4,8,6]}}', ask('media de 4, 8 y 6'));
  r.ok('frase: combinaciones con palabras', ask('combinaciones de diez en tres') === '{"op":"combinations","values":{"n":10,"r":3}}');
  r.ok('frase: binomial', ask('binomial n 10 p 0,5 k 3') === '{"op":"binomial","values":{"n":10,"p":0.5,"k":3,"mode":"exact"}}');
  r.ok('frase: «al menos 3» no es menos tres', ask('binomial con 10 ensayos, probabilidad 50% y al menos 3 éxitos') === '{"op":"binomial","values":{"n":10,"p":0.5,"k":3,"mode":"atLeast"}}', ask('binomial con 10 ensayos, probabilidad 50% y al menos 3 éxitos'));
  r.ok('frase: normal entre', /"kind":"between","a":85,"b":115/.test(ask('normal media 100 desviación 15 entre 85 y 115')));
  r.ok('una pregunta de teoria no es un calculo', !A.isStatsRequest('qué es la media de una muestra') && !A.isStatsRequest('me siento normal hoy') && !A.isStatsRequest('agrega una tarea para las 5') && !A.isStatsRequest('ponme una media hora de alarma a las 5'));
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
