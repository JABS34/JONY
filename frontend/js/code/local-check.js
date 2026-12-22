// Revision rapida de codigo sin IA: cierres que no cuadran y descuidos frecuentes. Funcion pura.
// Es una ayuda basica: no ejecuta el codigo ni sustituye a un compilador.
export const LANGUAGES = [['', 'Detectar solo'], ['JavaScript', 'JavaScript'], ['TypeScript', 'TypeScript'], ['Python', 'Python'], ['Java', 'Java'], ['C#', 'C#'], ['C++', 'C / C++'], ['PHP', 'PHP'], ['SQL', 'SQL'], ['HTML', 'HTML'], ['CSS', 'CSS']];

export function detectLanguage(code) {
  const tests = [
    ['PHP', /<\?php|\$\w+\s*=.*;/], ['HTML', /<!doctype html|<\/(?:div|html|body|p|script)>/i],
    ['Python', /^\s*(?:def \w+\(.*\)|class \w+.*:|from \w[\w.]* import |elif .*:|if .*:\s*$|for \w+ in .*:|print\()/m],
    ['Java', /\bpublic (?:static |final )*(?:class|void)\b[\s\S]*(?:System\.out|String\[\])|\bSystem\.out\./], ['C#', /\busing System\b|\bConsole\.Write|\bnamespace \w+/],
    ['C++', /#include\s*[<"]|\bstd::|\bint main\s*\(/], ['SQL', /^\s*(?:select\b[\s\S]+\bfrom|insert into|update \w+ set|create table|delete from)\b/im],
    ['TypeScript', /\binterface \w+\s*\{|:\s*(?:string|number|boolean)\b/], ['JavaScript', /\b(?:const|let|var|function)\b|=>|console\.log/], ['CSS', /^[^{}\n]+\{\s*[\w-]+\s*:[^{}]+;?\s*\}/m],
  ];
  return (tests.find(([, re]) => re.test(code)) || [''])[0];
}

const HASH = new Set(['Python', 'PHP']);
const SLASH = new Set(['JavaScript', 'TypeScript', 'Java', 'C#', 'C++', 'PHP', 'CSS']);

// Cambia comentarios y cadenas por espacios (mismas posiciones) para no confundir sus signos con codigo.
function blank(code, lang, issues) {
  let out = '';
  let line = 1;
  let i = 0;
  const skip = (n) => { for (let k = 0; k < n && i < code.length; k++, i++) { const c = code[i]; if (c === '\n') line++; out += c === '\n' ? '\n' : ' '; } };
  while (i < code.length) {
    const c = code[i];
    const two = code.slice(i, i + 2);
    const three = code.slice(i, i + 3);
    const toEol = () => { const e = code.indexOf('\n', i); return (e < 0 ? code.length : e) - i; };
    if ((SLASH.has(lang) && lang !== 'CSS' && two === '//') || (HASH.has(lang) && c === '#') || (lang === 'SQL' && two === '--')) { skip(toEol()); continue; }
    if ((SLASH.has(lang) || lang === 'SQL') && two === '/*') {
      const e = code.indexOf('*/', i + 2);
      if (e < 0) issues.push({ line, level: 'error', text: 'Comentario /* que nunca se cierra.' });
      skip((e < 0 ? code.length : e + 2) - i);
      continue;
    }
    if (lang === 'Python' && (three === '"""' || three === "'''")) {
      const e = code.indexOf(three, i + 3);
      if (e < 0) issues.push({ line, level: 'error', text: 'Texto con triple comilla que nunca se cierra.' });
      skip((e < 0 ? code.length : e + 3) - i);
      continue;
    }
    if (c === '"' || c === "'" || (c === '`' && ['JavaScript', 'TypeScript'].includes(lang))) {
      let e = i + 1;
      while (e < code.length && code[e] !== c && (c === '`' || code[e] !== '\n')) e += code[e] === '\\' ? 2 : 1;
      const closed = code[e] === c;
      if (!closed) issues.push({ line, level: 'error', text: 'Comilla ' + c + ' que no se cierra en la misma línea.' });
      skip((closed ? e + 1 : Math.min(e, code.length)) - i);
      continue;
    }
    if (c === '\n') line++;
    out += c;
    i++;
  }
  return out;
}

export function checkCode(code, language = '') {
  const lang = language || detectLanguage(code);
  const issues = [];
  if (lang === 'HTML' || !lang) return { language: lang, issues, lines: code.split('\n').length, supported: false };
  const plain = blank(code, lang, issues);

  const OPEN = { '(': ')', '[': ']', '{': '}' };
  const stack = [];
  let line = 1;
  // En JavaScript una expresion regular puede llevar cierres sueltos; ahi solo se avisa, no se afirma.
  const level = /[=(,:]\s*\/(?![/*]).+\//.test(code) && ['JavaScript', 'TypeScript'].includes(lang) ? 'warn' : 'error';
  for (const c of plain) {
    if (c === '\n') line++;
    else if (OPEN[c]) stack.push({ c, line });
    else if (c === ')' || c === ']' || c === '}') {
      const top = stack.pop();
      if (!top) { issues.push({ line, level, text: 'Sobra un «' + c + '»: no hay nada abierto antes.' }); break; }
      if (OPEN[top.c] !== c) { issues.push({ line, level, text: 'Se esperaba «' + OPEN[top.c] + '» para cerrar el «' + top.c + '» de la línea ' + top.line + ', pero hay «' + c + '».' }); stack.length = 0; break; }
    }
  }
  if (stack.length) { const top = stack[stack.length - 1]; issues.push({ line: top.line, level, text: 'El «' + top.c + '» de esta línea nunca se cierra.' }); }

  const js = lang === 'JavaScript' || lang === 'TypeScript';
  const original = code.split('\n');
  plain.split('\n').forEach((l, i) => {
    const warn = (text) => issues.push({ line: i + 1, level: 'warn', text });
    if (js && /[^=!<>]==[^=]|!=[^=]/.test(l)) warn('Usa === o !== para comparar sin conversiones sorpresa.');
    if (js && /\bvar\s/.test(l)) warn('Prefiere let o const en lugar de var.');
    if (/\b(?:if|while)\s*\([^=!<>()]*[^=!<>]=[^=>][^()]*\)/.test(l) && lang !== 'SQL') warn('Hay un solo = dentro de la condición: eso asigna, no compara.');
    if (/\beval\s*\(/.test(l)) warn('La función eval ejecuta texto como código: es un riesgo de seguridad.');
    if (js && /\.innerHTML\s*\+?=/.test(l)) warn('innerHTML con datos del usuario permite inyectar código (XSS). Usa textContent.');
    if (lang === 'Python' && /^\s*except\s*:/.test(l)) warn('except sin tipo esconde cualquier error. Indica cuál esperas.');
    if (lang === 'Python' && /^\s*(?:if|elif|else|for|while|def|class|try|except|finally)\b[^:]*$/.test(l) && l.trim() && !/[([{,\\]\s*$/.test(l) && !/\bif\b.+\belse\b/.test(l.trim().replace(/^if/, '')) && !stack.length) warn('A esta línea parece faltarle «:» al final.');
    if (/(?:select|insert into|update|delete from)\b[^;]*["']\s*(?:\+|\.|%)\s*\$?\w/i.test(original[i]) && lang !== 'SQL') warn('Consulta SQL armada pegando variables: permite inyección SQL. Usa parámetros.');
    if (/\b(?:password|passwd|contrasena|api_?key|secret|token)\b\s*[:=]\s*["'][^"']{4,}["']/i.test(original[i])) warn('Parece haber una clave escrita en el código. Muévela a un archivo .env.');
  });
  if (lang === 'Python' && /^\t/m.test(code) && /^ {2,}/m.test(code)) issues.push({ line: 1, level: 'warn', text: 'Mezclas tabuladores y espacios al inicio de línea: en Python eso da error.' });
  issues.sort((a, b) => a.line - b.line);
  return { language: lang, issues: issues.slice(0, 30), lines: original.length, supported: true };
}
