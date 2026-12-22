// Deteccion de la palabra de activacion ("Oye JONY"). Funciones puras, sin DOM.
// El reconocimiento de voz escribe el nombre de muchas formas (Johnny, Yoni...), por eso hay variantes.
const NAME = '(?:jony|jonny|johnny|johny|jhony|jhonny|joni|jonni|yoni|yony|yonny|yonni|chony|llony|joney)';
const PREFIX = '(?:oye|oiga|hey|ey|ei|eh|ok|okay|hola|mira)';
const RE_PREFIXED = new RegExp('\\b' + PREFIX + '\\s+' + NAME + '\\b');
const RE_LEADING = new RegExp('^\\s*' + NAME + '\\b');

const ACCENTS = {
  'á': 'a', 'à': 'a', 'ä': 'a', 'â': 'a',
  'é': 'e', 'è': 'e', 'ë': 'e', 'ê': 'e',
  'í': 'i', 'ì': 'i', 'ï': 'i', 'î': 'i',
  'ó': 'o', 'ò': 'o', 'ö': 'o', 'ô': 'o',
  'ú': 'u', 'ù': 'u', 'ü': 'u', 'û': 'u',
  'ñ': 'n',
};

// Normaliza sin cambiar la longitud, para poder cortar el texto original en la misma posicion.
export function alignNormalize(text) {
  const lower = String(text).toLowerCase();
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (ACCENTS[ch]) out += ACCENTS[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += ' ';
  }
  return out;
}

// -> { woke, command }. command es lo que se dijo despues de llamar a JONY (puede ser '').
// Si no hubo llamada, command es el texto completo.
export function extractCommand(text) {
  const raw = String(text || '').trim();
  const aligned = alignNormalize(raw);
  const m = RE_PREFIXED.exec(aligned) || RE_LEADING.exec(aligned);
  if (!m) return { woke: false, command: raw };
  const source = raw.length === aligned.length ? raw : aligned;
  const command = source
    .slice(m.index + m[0].length)
    .replace(/^[\s,.:;!¡?¿\-–—]+/, '')
    .trim();
  return { woke: true, command };
}
