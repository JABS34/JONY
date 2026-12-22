// Documento = texto con marcas sencillas: "# Titulo", "## Subtitulo", "- punto". Funciones puras.
export function parseBlocks(text) {
  const blocks = [];
  let inRefs = false;
  for (const line of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    const s = line.replace(/\s+/g, ' ').trim();
    if (!s) continue;
    const m = /^(#{1,2}) (.+)$/.exec(s);
    if (m) {
      const type = m[1].length === 1 ? 'h1' : 'h2';
      if (type === 'h1') inRefs = /^(?:referencias|bibliograf[ií]a)\b/i.test(m[2]);
      blocks.push({ type, text: m[2] });
    } else if (/^[-•*] /.test(s) && !inRefs) blocks.push({ type: 'bullet', text: s.slice(2) });
    else blocks.push({ type: inRefs ? 'ref' : 'p', text: s.replace(/^[-•*] /, '') });
  }
  return blocks;
}

export const countWords = (text) => (String(text).match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu) || []).length;

// Nombre de archivo valido en Windows.
export function safeFileName(title, ext) {
  const base = String(title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s-]/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60).replace(/^[-_]+|[-_]+$/g, '');
  const reserved = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(base);
  return (reserved || !base ? 'documento' + (base ? '-' + base : '') : base) + '.' + ext;
}

// Portada ULEAM: lineas en orden, sin las que quedaron vacias.
export function coverLines(c) {
  return [
    { text: 'UNIVERSIDAD LAICA ELOY ALFARO DE MANABÍ', bold: true, size: 16 },
    { text: c.faculty, bold: true, size: 14 },
    { text: c.career && 'Carrera: ' + c.career, size: 12 },
    { gap: true },
    { text: c.title, bold: true, size: 16 },
    { gap: true },
    { text: c.subject && 'Asignatura: ' + c.subject, size: 12 },
    { text: c.author && 'Autor: ' + c.author, size: 12 },
    { text: c.teacher && 'Docente: ' + c.teacher, size: 12 },
    { text: c.period && 'Período académico: ' + c.period, size: 12 },
    { gap: true },
    { text: c.place, size: 12 },
  ].filter((l) => l.gap || (l.text && l.text.trim()));
}

// Formato: ULEAM (guia de integracion curricular, PAT-04-F-019) o sencillo.
export const FORMATS = {
  uleam: { size: 12, line: 1.5, indent: 36, justify: true, after: 0 },
  simple: { size: 12, line: 1.15, indent: 0, justify: false, after: 8 },
};
