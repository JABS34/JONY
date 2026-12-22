'use strict';
// Documentos sin pantalla: ZIP, Word, PDF, trozos, dictado, resumen por partes y nombres de archivo.
const zlib = require('zlib');
const { JSDOM } = require('jsdom');
const { makeReporter } = require('../helpers/harness');
const { loadModule } = require('../helpers/esm');
const { validateHomework } = require('../../backend/docs/service');

const r = makeReporter('unit/docs-logic');
const { window } = new JSDOM('');
global.DOMParser = window.DOMParser;

// ZIP comprimido como los que crea Word (el nuestro escribe sin comprimir).
function deflatedZip(name, text, { flags = 0 } = {}) {
  const n = Buffer.from(name); const raw = Buffer.from(text); const data = zlib.deflateRawSync(raw);
  const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(flags, 6); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(flags, 8); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(raw.length, 24); cen.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(30 + n.length + data.length, 16);
  const b = Buffer.concat([head, n, data, cen, n, end]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const file = (name, data) => ({ name, size: data.byteLength, arrayBuffer: async () => data, text: async () => new TextDecoder().decode(data) });

(async () => {
  const model = await loadModule('js/docs/model.js');
  const zip = await loadModule('js/docs/zip.js');
  const { buildDocx } = await loadModule('js/docs/docx-write.js');
  const pdf = await loadModule('js/docs/pdf-write.js');
  const { splitByBytes, jsonBytes } = await loadModule('js/docs/chunks.js');
  const { readFile, joinItems } = await loadModule('js/docs/read-file.js');
  const { appendDictation, dictationControl } = await loadModule('js/docs/dictation-text.js');
  const { summarizeDocument, MAX_PARTS } = await loadModule('js/docs/summarize.js');

  // ---- Modelo ----
  const blocks = model.parseBlocks('# Uno\nHola & <b>mundo</b>\n\n- punto\n## Dos\n# Referencias\n- Pérez, J. (2020).');
  r.ok('titulos, puntos y referencias', blocks.map((b) => b.type).join() === 'h1,p,bullet,h2,h1,ref', JSON.stringify(blocks));
  r.ok('nombres de archivo validos en Windows', model.safeFileName('Año: ¿redes/IP?', 'pdf') === 'Ano-redes-IP.pdf' && model.safeFileName('CON', 'docx') === 'documento-CON.docx' && model.safeFileName('../..', 'pdf') === 'documento.pdf', model.safeFileName('Año: ¿redes/IP?', 'pdf'));
  r.ok('cuenta palabras', model.countWords('Hola, 3,5 niños y nada más.') === 6, model.countWords('Hola, 3,5 niños y nada más.'));

  // ---- Word: lo que escribo, lo leo igual ----
  const cover = { faculty: 'F', career: 'Sistemas', subject: 'Redes', author: 'Ana', teacher: 'T', period: '2026', place: 'Manta' };
  for (const format of ['simple', 'uleam']) {
    const bytes = buildDocx({ title: 'Prueba', format, cover, blocks });
    r.ok('Word ' + format + ': CRC y XML correctos', zip.crc32(Buffer.from('123456789')) === 0xcbf43926 && !new window.DOMParser().parseFromString(new TextDecoder().decode(await zip.readEntry(bytes.buffer, 'word/document.xml')), 'application/xml').querySelector('parsererror'));
    const back = await readFile(file('a.docx', bytes.buffer));
    r.ok('Word ' + format + ': se vuelve a leer con titulos y simbolos', /# Uno/.test(back.text) && /Hola & <b>mundo<\/b>/.test(back.text) && /## Dos/.test(back.text), back.text);
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const xml = '<w:document ' + W + '><w:body><w:p><w:pPr><w:pStyle w:val="Ttulo1"/></w:pPr><w:r><w:t>Tema</w:t></w:r></w:p><w:p><w:r><w:t>ho</w:t></w:r><w:r><w:t>la</w:t><w:tab/><w:t>ñ</w:t></w:r><w:del><w:r><w:delText>borrado</w:delText></w:r></w:del></w:p></w:body></w:document>';
  r.ok('Word comprimido, en español y con cambios', (await readFile(file('b.DOCX', deflatedZip('word/document.xml', xml)))).text === '# Tema\nhola ñ');

  const fails = async (name, data, re) => { try { await readFile(file(name, data)); return false; } catch (e) { return e.name === 'FileError' && re.test(e.message); } };
  const junk = new TextEncoder().encode('esto no es un zip').buffer;
  r.ok('archivos malos: mensaje claro', await fails('a.docx', junk, /dañado/) && await fails('a.docx', deflatedZip('otro.xml', 'x'), /no parece/) && await fails('a.doc', junk, /\.docx/) && await fails('a.exe', junk, /Solo puedo/) && await fails('a.txt', new ArrayBuffer(0), /vacío/) && await fails('a.pdf', { byteLength: 26 * 1024 * 1024 }, /25 MB/));
  r.ok('Word bomba: se corta al pasar el limite', await zip.readEntry(deflatedZip('x', 'a'.repeat(200000)), 'x', 50000).then(() => false, (e) => e.message === 'too-big'));
  r.ok('texto de un PDF: une palabras cortadas y lineas', joinItems([{ str: 'La redu-', hasEOL: true }, { str: 'ndancia', hasEOL: true }, { str: 'ayuda.', hasEOL: true }, { str: 'Otra', hasEOL: false }]) === 'La redundancia ayuda.\nOtra', joinItems([{ str: 'La redu-', hasEOL: true }, { str: 'ndancia', hasEOL: true }, { str: 'ayuda.', hasEOL: true }, { str: 'Otra', hasEOL: false }]));

  // ---- PDF ----
  const out = pdf.buildPdf({ title: 'Ñandú (1)', format: 'uleam', cover, blocks: [...blocks, { type: 'p', text: 'Emoji 😀 y ' + 'palabra '.repeat(3000) }] });
  const raw = Buffer.from(out.bytes).toString('latin1');
  const at = Number(/startxref\s+(\d+)/.exec(raw)[1]);
  const offsets = [...raw.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
  r.ok('PDF: cabecera, paginas y tabla de posiciones exacta', raw.startsWith('%PDF-1.') && raw.trimEnd().endsWith('%%EOF') && out.pages > 5 && offsets.length > 5 && offsets.every((o, i) => raw.startsWith((i + 1) + ' 0 obj', o)), out.pages);
  r.ok('PDF: avisa de los simbolos que no existen en su letra', out.lost === 1, out.lost);

  // ---- Trozos ----
  const long = ('Una frase con "comillas" y eñes. '.repeat(40) + '\n').repeat(40) + 'x'.repeat(30000);
  const parts = splitByBytes(long, 12000);
  r.ok('trozos: caben y no se pierde nada', parts.every((p) => jsonBytes(p) <= 12000) && parts.join('').replace(/\s/g, '') === long.replace(/\s/g, ''));
  r.ok('trozos: texto vacio', splitByBytes(' \n ').length === 0);

  // ---- Resumen por partes ----
  const stages = [];
  const ask = async (t, stage) => { stages.push(stage); return { summary: 'R' + stages.length, source: 'ai', notice: '' }; };
  let s = await summarizeDocument('corto', ask);
  r.ok('documento corto: una sola peticion', stages.join() === 'single' && s.notice === '');
  stages.length = 0;
  s = await summarizeDocument(('Frase de prueba. '.repeat(600) + '\n').repeat(MAX_PARTS + 4), ask);
  r.ok('documento enorme: limite de partes y aviso', stages.length === MAX_PARTS + 1 && stages.at(-1) === 'final' && /primer \d+ %/.test(s.notice), s.notice);

  // ---- Dictado ----
  const dictate = (...t) => t.reduce(appendDictation, '');
  const eq = (name, got, want) => r.ok(name, got === want, JSON.stringify(got));
  eq('dictado: mayusculas, comas y punto aparte', dictate('hola mundo coma esto es una prueba punto y aparte', 'nuevo párrafo aquí punto'), 'Hola mundo, esto es una prueba.\nAquí.');
  eq('dictado: titulo y subtitulo', dictate('título introducción', 'la red crece punto final', 'subtítulo alcance'), '# Introducción\nLa red crece.\n## Alcance\n');
  eq('dictado: viñetas', dictate('viñeta router', 'viñeta switch'), '- Router\n- Switch\n');
  eq('dictado: parentesis y dos puntos', dictate('hay dos tipos dos puntos físico abre paréntesis cable cierra paréntesis'), 'Hay dos tipos: físico (cable)');
  eq('dictado: no toca palabras normales', dictate('el punto de acceso está en coma-nda'), 'El punto de acceso está en coma-nda');
  eq('dictado: sigue la frase sin mayuscula', dictate('la red', 'es rápida'), 'La red es rápida');
  r.ok('controles del dictado', dictationControl('Termina el dictado.') === 'stop' && dictationControl('borra eso') === 'undo' && dictationControl('lee lo que llevo') === 'read' && dictationControl('el dictado termina bien') === null);

  // ---- Validacion de la tarea que escribe la IA ----
  const sec = (n) => ({ heading: 'S' + n, text: 'Texto' });
  r.ok('tarea de la IA: valida', validateHomework({ title: 'T', sections: [sec(1), sec(2), sec(3)] }).sections.length === 3);
  r.ok('tarea de la IA: rechaza formas raras', [{ title: 'T', sections: [sec(1)] }, { title: 'T', sections: [sec(1), sec(2), null] }, { title: '', sections: [sec(1), sec(2), sec(3)] }, { title: 'T', sections: [sec(1), sec(2), { heading: 'x', text: 'y', html: 'z' }] }, { title: 'T' }].every((x) => validateHomework(x) === null));
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
