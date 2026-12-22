// Lee el texto de un PDF, Word (.docx) o texto. Todo ocurre en el navegador: el archivo no se sube a ningun lado.
import { readEntry } from './zip.js';

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_PAGES = 400;

export class FileError extends Error {
  constructor(message) { super(message); this.name = 'FileError'; }
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export function docxXmlToText(xml) {
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  if (dom.getElementsByTagName('parsererror').length) throw new FileError('El archivo de Word está dañado.');
  const lines = [];
  for (const p of dom.getElementsByTagNameNS(W, 'p')) {
    let text = '';
    const walk = (node) => {
      for (const n of node.childNodes) {
        if (n.nodeType !== 1 || (n.localName === 'p' && n.namespaceURI === W) || n.localName === 'del' || n.localName === 'Fallback') continue;
        if (n.localName === 't') text += n.textContent;
        else if (n.localName === 'tab') text += ' ';
        else if (n.localName === 'br' || n.localName === 'cr') text += '\n';
        else if (n.localName !== 'pPr' && n.localName !== 'rPr') walk(n);
      }
    };
    walk(p);
    if (!text.trim()) continue;
    const style = p.getElementsByTagNameNS(W, 'pStyle')[0];
    const id = style ? style.getAttributeNS(W, 'val') || '' : '';
    const level = /^(?:Heading|T[ií]tulo|Ttulo)\s?(\d)$/i.exec(id);
    lines.push((level ? (level[1] === '1' ? '# ' : '## ') : '') + text.trim());
  }
  return lines.join('\n');
}

async function readDocx(buffer) {
  let entry;
  try {
    entry = await readEntry(buffer, 'word/document.xml');
  } catch (err) {
    throw new FileError(err.message === 'too-big' ? 'Ese documento de Word es demasiado grande por dentro.' : 'El archivo de Word está dañado o tiene contraseña.');
  }
  if (!entry) throw new FileError('Ese archivo no parece un documento de Word.');
  return docxXmlToText(new TextDecoder().decode(entry));
}

let pdfjs = null;
async function loadPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  }
  return pdfjs;
}

async function readPdf(buffer, onProgress, signal) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, enableXfa: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 });
  try {
    let pdf;
    try {
      pdf = await task.promise;
    } catch (err) {
      throw new FileError(err && err.name === 'PasswordException' ? 'Ese PDF tiene contraseña. Quítasela y vuelve a intentarlo.' : 'No pude abrir ese PDF: está dañado o no es un PDF.');
    }
    const total = Math.min(pdf.numPages, MAX_PAGES);
    const out = [];
    for (let i = 1; i <= total; i++) {
      if (signal && signal.aborted) throw new FileError('Lectura cancelada.');
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      out.push(joinItems(items));
      page.cleanup();
      onProgress(i, total);
    }
    return { text: out.join('\n\n').trim(), pages: pdf.numPages, truncated: pdf.numPages > total };
  } finally {
    task.destroy().catch(() => {});
  }
}

// Une los trozos de una pagina: respeta lineas y junta las palabras cortadas con guion al final.
export function joinItems(items) {
  let text = '';
  for (const it of items) if (typeof it.str === 'string') text += it.str + (it.hasEOL ? '\n' : '');
  return text.replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/([^\n.!?:;])\n(?=[\p{Ll}(])/gu, '$1 ').replace(/\n{3,}/g, '\n\n').trim();
}

// -> { name, text, pages?, truncated? }
export async function readFile(file, { onProgress = () => {}, signal } = {}) {
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name) || ['', ''])[1].toLowerCase();
  if (file.size > MAX_BYTES) throw new FileError('El archivo pesa más de 25 MB. Usa uno más pequeño.');
  if (!file.size) throw new FileError('El archivo está vacío.');
  if (ext === 'doc') throw new FileError('El formato .doc antiguo no se puede leer. Ábrelo en Word y guárdalo como .docx.');
  let result;
  if (ext === 'pdf') result = await readPdf(await file.arrayBuffer(), onProgress, signal);
  else if (ext === 'docx') result = { text: await readDocx(await file.arrayBuffer()) };
  else if (['txt', 'md'].includes(ext)) result = { text: (await file.text()).replace(/^\uFEFF/, '') };
  else throw new FileError('Solo puedo leer PDF, Word (.docx) y texto (.txt, .md).');
  if (!result.text.trim()) throw new FileError(ext === 'pdf' ? 'Ese PDF no tiene texto: parece escaneado (son imágenes). Necesitas una versión con texto seleccionable.' : 'El archivo no tiene texto.');
  return { name: file.name, ...result };
}
