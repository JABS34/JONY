// Parte un texto largo en trozos para la sintesis de voz (Chrome corta las frases muy largas).
export function splitForSpeech(text, max = 180) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?;:\n]+[.!?;:]*\s*/g) || [clean];
  const chunks = [];
  let current = '';
  const flush = () => { if (current.trim()) chunks.push(current.trim()); current = ''; };

  for (const sentence of sentences) {
    if (sentence.length > max) {
      flush();
      // Frase muy larga sin puntuacion: se corta por comas y, si hace falta, por espacios.
      let rest = sentence;
      while (rest.length > max) {
        let end = rest.lastIndexOf(',', max - 1) + 1; // corta despues de una coma (0 si no hay)
        if (end < max * 0.4) {
          const space = rest.lastIndexOf(' ', max);
          end = space > 0 ? space : max;
        }
        chunks.push(rest.slice(0, end).trim());
        rest = rest.slice(end).trim();
      }
      current = rest;
      continue;
    }
    if ((current + sentence).length > max) flush();
    current += sentence;
  }
  flush();
  return chunks.filter(Boolean);
}
