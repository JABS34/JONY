// Descarga el borrador en Word o PDF.
import { download } from '../core/download.js';
import { say } from '../core/assistant.js';
import { logError } from '../core/registry.js';
import * as draft from './draft.js';
import { parseBlocks, safeFileName } from './model.js';

export async function exportDraft(kind, called = false) {
  const { title, format, cover, text } = draft.get();
  const blocks = parseBlocks(text);
  if (!blocks.length) return say('El documento está vacío. Escribe o dicta algo primero.', { called });
  const doc = { title: title.trim(), format, cover, blocks };
  try {
    if (kind === 'pdf') {
      const { buildPdf } = await import('./pdf-write.js');
      const { bytes, pages, lost } = buildPdf(doc);
      download(safeFileName(doc.title, 'pdf'), bytes, 'application/pdf');
      return say('Listo, descargué el PDF: ' + pages + (pages === 1 ? ' página.' : ' páginas.') + (lost ? ' Ojo: ' + lost + (lost === 1 ? ' símbolo no existe' : ' símbolos no existen') + ' en la letra del PDF y salió como «?». En Word sí se conserva.' : ''), { called });
    }
    const { buildDocx, DOCX_TYPE } = await import('./docx-write.js');
    download(safeFileName(doc.title, 'docx'), buildDocx(doc), DOCX_TYPE);
    return say('Listo, descargué el documento de Word.', { called });
  } catch (err) {
    logError('documentos/export.js', err && err.message);
    return say('No pude crear el archivo: ' + ((err && err.message) || 'error desconocido') + '.', { called });
  }
}
