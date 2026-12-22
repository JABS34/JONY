// De frase hablada a expresion: "raiz cuadrada de 81 mas 3 por 2" -> "sqrt(81)+3*2". Funciones puras.
const UNITS = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const NAMES = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|') + '|mil|millones|millon';
// Una tira de palabras de numero; una cifra cuenta si le sigue la escala ("3 mil").
const RUN = new RegExp('\\b(?:(?:' + NAMES + ')|\\d+(?=\\s+(?:mil|millones|millon)\\b))\\b(?:\\s+(?:y\\s+)?(?:' + NAMES + ')\\b)*', 'g');

// "dos mil quinientos treinta y dos" -> "2532". Lo que no compone un solo numero queda separado: "cinco tres" -> "5 3".
export function wordsToNumbers(text) {
  return fold(text).replace(RUN, (run) => {
    const out = [];
    let millions = 0; let thousands = 0; let part = 0; let on = false;
    const flush = () => { if (on) out.push(millions + thousands + part); millions = 0; thousands = 0; part = 0; on = false; };
    for (const w of run.split(/\s+(?:y\s+)?/)) {
      if (w === 'mil') {
        if (thousands) flush();
        thousands = (part || 1) * 1000; part = 0;
      } else if (w.startsWith('millon')) {
        if (millions) flush();
        millions = (thousands + part || 1) * 1e6; thousands = 0; part = 0;
      } else {
        const v = /^\d/.test(w) ? Number(w) : UNITS[w];
        const fits = part === 0 || (part % 100 === 0 && v < 100) || (part % 10 === 0 && part % 100 >= 30 && v < 10);
        if (!fits) flush();
        part += v;
      }
      on = true;
    }
    flush();
    return out.join(' ');
  });
}

const PREFIX = /^\s*(?:¿\s*)?(?:(?:me )?(?:puedes )?(?:calcula|calculame|calcular|resuelve|resolver|dime)?\s*(?:cuanto (?:es|son|da|seria|vale)|cual es el resultado de|el resultado de|calcula|calculame|calcular|resuelve))?\s*:?\s*(?:(?:la|el|los) (?=raiz|factorial|seno|coseno|tangente|logaritmo|\d))?/;

export function hasCalcPrefix(text) {
  return /^\s*¿?\s*(?:cuanto (?:es|son|da|seria|vale)|calcula|calculame|calcular|resuelve|cual es el resultado de|dime cuanto (?:es|da))\b/.test(fold(text));
}

export function speechToExpression(text) {
  let s = fold(text).replace(/[¿?¡]/g, ' ').replace(PREFIX, ' ');
  s = wordsToNumbers(s.replace(/\bpor ?ciento\b/g, '%'));
  const rules = [
    [/(\d)\s+(?:coma|punto)\s+(?=\d)/g, '$1.'],
    [/(\d)\s*%\s*(?:de|del)\s+/g, '$1% * '],
    [/\braiz cubica (?:de |del )?/g, 'cbrt '], [/\braiz (?:cuadrada )?(?:de |del )?/g, 'sqrt '],
    [/\bfactorial (?:de |del )?(\d+)/g, '($1)!'], [/\s+factorial\b/g, '!'],
    [/\blogaritmo natural (?:de |del )?/g, 'ln '], [/\blogaritmo (?:en base 10 |decimal )?(?:de |del )?/g, 'log '],
    [/\bseno (?:de |del )?/g, 'sin '], [/\bcoseno (?:de |del )?/g, 'cos '], [/\btangente (?:de |del )?/g, 'tan '],
    [/\s+(?:elevado|elevada) (?:a la|al|a) (?:potencia (?:de )?)?/g, '^'], [/\s+(?:al cuadrado|elevado al cuadrado)\b/g, '^2'], [/\s+al cubo\b/g, '^3'], [/\s+a la (?=\d)/g, '^'],
    [/\b(?:multiplicado|multiplicada) por\b/g, '*'], [/\b(?:dividido|dividida) (?:entre|para|por)\b/g, '/'], [/\bdivide\b/g, '/'],
    [/\bmas\b/g, '+'], [/\bmenos\b/g, '-'], [/\bpor\b/g, '*'], [/\b(?:entre|sobre)\b/g, '/'],
    [/\babre parentesis\b/g, '('], [/\bcierra parentesis\b/g, ')'], [/\bgrados?\b/g, '°'], [/\b(?:el resultado|la respuesta|eso)\b/g, 'ans'],
    [/(\d)\s*x\s*(?=[\d(])/g, '$1*'],
  ];
  for (const [re, to] of rules) s = s.replace(re, to);
  return s.replace(/[.,]+\s*$/, '').replace(/\s+/g, ' ').trim();
}
