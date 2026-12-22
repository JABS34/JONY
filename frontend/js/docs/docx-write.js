// Crea un .docx real (Word, LibreOffice y Google Docs) sin librerias. Funciones puras.
import { writeZip } from './zip.js';
import { FORMATS, coverLines } from './model.js';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const esc = (s) => String(s)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const run = (text, props = '') => '<w:r>' + (props ? '<w:rPr>' + props + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>';
const para = (style, inner, extra = '') => '<w:p><w:pPr>' + (style ? '<w:pStyle w:val="' + style + '"/>' : '') + extra + '</w:pPr>' + inner + '</w:p>';

const section = (numbering) => '<w:sectPr><w:footerReference w:type="default" r:id="rId3"/>' +
  '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>' +
  '<w:pgNumType w:fmt="' + numbering + '" w:start="1"/></w:sectPr>';

function styles(f) {
  const line = Math.round(f.line * 240);
  const style = (id, name, ppr, rpr = '', next = '') => '<w:style w:type="paragraph" ' + (id === 'Normal' ? 'w:default="1" ' : '') + 'w:styleId="' + id + '"><w:name w:val="' + name + '"/>' +
    (id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>') + next + '<w:qFormat/><w:pPr>' + ppr + '</w:pPr>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '</w:style>';
  const nextBody = '<w:next w:val="Cuerpo"/>';
  return HEAD + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>' +
    '<w:sz w:val="' + f.size * 2 + '"/><w:szCs w:val="' + f.size * 2 + '"/><w:lang w:val="es-EC"/></w:rPr></w:rPrDefault></w:docDefaults>' +
    style('Normal', 'Normal', '<w:spacing w:before="0" w:after="0" w:line="' + line + '" w:lineRule="auto"/>') +
    style('Cuerpo', 'Cuerpo', '<w:spacing w:after="' + f.after * 20 + '"/><w:ind w:firstLine="' + f.indent * 20 + '"/><w:jc w:val="' + (f.justify ? 'both' : 'left') + '"/>') +
    style('Title', 'Title', '<w:spacing w:after="240"/><w:jc w:val="center"/>', '<w:b/><w:sz w:val="32"/>', nextBody) +
    style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="28"/>', nextBody) +
    style('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="1"/>', '<w:b/>', nextBody) +
    style('ListBullet', 'List Bullet', '<w:numPr><w:numId w:val="1"/></w:numPr>') +
    style('Referencia', 'Referencia', '<w:spacing w:line="480" w:lineRule="auto"/><w:ind w:left="720" w:hanging="720"/>') +
    '</w:styles>';
}

const STYLE_OF = { h1: 'Heading1', h2: 'Heading2', p: 'Cuerpo', bullet: 'ListBullet', ref: 'Referencia' };

// doc: { title, format: 'uleam'|'simple', cover: {...}, blocks: [{type,text}] } -> Uint8Array
export function buildDocx(doc) {
  const f = FORMATS[doc.format] || FORMATS.simple;
  let body = '';
  if (doc.format === 'uleam') {
    const lines = coverLines({ ...doc.cover, title: doc.title });
    body += lines.map((l) => (l.gap ? para('', '').repeat(3) : para('', run(l.text, (l.bold ? '<w:b/>' : '') + '<w:sz w:val="' + l.size * 2 + '"/>'), '<w:jc w:val="center"/>'))).join('');
    body += '<w:p><w:pPr>' + section('lowerRoman') + '</w:pPr></w:p>';
  } else if (doc.title) body += para('Title', run(doc.title));
  body += doc.blocks.map((b) => para(STYLE_OF[b.type], run(b.text))).join('') || para('', '');

  const rel = (id, type, target) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + type + '" Target="' + target + '"/>';
  const RELS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
  const type = (part, t) => '<Override PartName="/word/' + part + '.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' + t + '+xml"/>';
  return writeZip([
    ['[Content_Types].xml', HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      type('document', 'document.main') + type('styles', 'styles') + type('numbering', 'numbering') + type('footer1', 'footer') + '</Types>'],
    ['_rels/.rels', HEAD + '<Relationships ' + RELS + '>' + rel('rId1', 'officeDocument', 'word/document.xml') + '</Relationships>'],
    ['word/document.xml', HEAD + '<w:document ' + NS + '><w:body>' + body + section('decimal') + '</w:body></w:document>'],
    ['word/_rels/document.xml.rels', HEAD + '<Relationships ' + RELS + '>' + rel('rId1', 'styles', 'styles.xml') + rel('rId2', 'numbering', 'numbering.xml') + rel('rId3', 'footer', 'footer1.xml') + '</Relationships>'],
    ['word/styles.xml', styles(f)],
    ['word/numbering.xml', HEAD + '<w:numbering ' + NS + '><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>'],
    ['word/footer1.xml', HEAD + '<w:ftr ' + NS + '>' + para('', '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run('1') + '<w:r><w:fldChar w:fldCharType="end"/></w:r>', '<w:jc w:val="center"/>') + '</w:ftr>'],
  ]);
}

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
