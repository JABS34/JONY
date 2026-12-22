// Resume un documento de cualquier largo: por partes y luego une los resumenes.
import { splitByBytes } from './chunks.js';

export const MAX_PARTS = 12;

// ask(texto, etapa) -> { summary, source, notice }. onProgress(hecho, total)
export async function summarizeDocument(text, ask, onProgress = () => {}) {
  let parts = splitByBytes(text);
  const total = parts.length;
  parts = parts.slice(0, MAX_PARTS);
  const cut = total > MAX_PARTS ? 'El documento es muy largo: resumí aproximadamente el primer ' + Math.round((MAX_PARTS / total) * 100) + ' %.' : '';
  if (parts.length === 1) return finish(await ask(parts[0], 'single'), cut, false);

  const notes = [];
  let anyLocal = false;
  for (const [i, part] of parts.entries()) {
    onProgress(i, parts.length + 1);
    const r = await ask(part, 'part');
    anyLocal = anyLocal || r.source === 'local';
    notes.push(r.summary.slice(0, 950));
  }
  onProgress(parts.length, parts.length + 1);
  return finish(await ask(splitByBytes(notes.join('\n'), 13000)[0], 'final'), cut, anyLocal);
}

function finish({ summary, source, notice }, cut, anyLocal) {
  const local = source === 'local' ? 'Hecho sin IA: son las frases más importantes del documento, tal como están escritas. ' + (notice || '')
    : anyLocal ? 'La IA falló en alguna parte y ahí usé las frases más importantes del texto.' : '';
  return { summary, source, notice: [cut, local].filter(Boolean).join(' ').trim() };
}
