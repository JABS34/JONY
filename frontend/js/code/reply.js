// Separa una respuesta de la IA en parrafos, puntos y bloques de codigo. Funcion pura.
export function parseReply(text) {
  const parts = [];
  let code = null;
  for (const line of String(text).split('\n')) {
    const fence = /^\s*```\s*([\w+#.-]*)\s*$/.exec(line);
    if (fence && !code) code = { type: 'code', lang: fence[1], lines: [] };
    else if (fence) { parts.push({ type: 'code', lang: code.lang, text: code.lines.join('\n') }); code = null; } else if (code) code.lines.push(line);
    else if (line.trim()) parts.push(/^\s*[-•] /.test(line) ? { type: 'bullet', text: line.replace(/^\s*[-•] /, '') } : { type: 'p', text: line.trim() });
  }
  if (code && code.lines.length) parts.push({ type: 'code', lang: code.lang, text: code.lines.join('\n') }); // bloque sin cerrar
  return parts;
}
export const spokenReply = (text) => parseReply(text).filter((p) => p.type !== 'code').map((p) => p.text).join(' ').slice(0, 1500);
