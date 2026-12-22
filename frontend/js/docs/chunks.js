// Parte un documento en trozos que caben en una peticion (el servidor admite 16 KB). Corta por parrafos y frases.
const encoder = new TextEncoder();
export const jsonBytes = (s) => encoder.encode(JSON.stringify(s)).length;

export function splitByBytes(text, max = 12000) {
  const pieces = [];
  for (const block of String(text).split(/\n+/)) {
    const clean = block.trim();
    if (!clean) continue;
    if (jsonBytes(clean) <= max) { pieces.push(clean); continue; }
    for (const sentence of clean.match(/.+?(?:[.!?]+(?=\s|$)|$)/gs) || [clean]) {
      let rest = sentence.trim();
      while (jsonBytes(rest) > max) { // una "frase" gigante sin puntos: se corta a la fuerza
        const cut = Math.floor(max / 6); // ni en el peor caso (\uXXXX) se pasa
        pieces.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      if (rest) pieces.push(rest);
    }
  }
  const chunks = [];
  let current = '';
  for (const p of pieces) {
    const joined = current ? current + '\n' + p : p;
    if (current && jsonBytes(joined) > max) { chunks.push(current); current = p; } else current = joined;
  }
  if (current) chunks.push(current);
  return chunks;
}
