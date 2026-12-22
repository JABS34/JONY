// De un documento o del portafolio a diapositivas. Funciones puras.
const MAX_ITEMS = 6;
const MAX_CHARS = 420;

// Un parrafo largo se vuelve varias ideas: una por frase, sin cortar palabras.
function split(text) {
  if (text.length <= 220) return [text];
  const out = [];
  for (const sentence of text.match(/.+?(?:[.!?…]+(?=\s|$)|$)/gs) || [text]) {
    let rest = sentence.trim();
    while (rest.length > MAX_CHARS) {
      const cut = rest.lastIndexOf(' ', MAX_CHARS);
      const at = cut > 0 ? cut : MAX_CHARS;
      out.push(rest.slice(0, at));
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

// -> [{ kind: 'cover'|'content', title, subtitle?, items: [{ type, text }] }]
export function fromBlocks(blocks, { title = '', subtitle = '' } = {}) {
  const slides = [];
  if (title) slides.push({ kind: 'cover', title, subtitle, items: [] });
  let current = null;
  const open = (name) => { current = { kind: 'content', title: name, items: [], size: 0 }; slides.push(current); };
  for (const b of blocks) {
    if (b.type === 'h1') { open(b.text); continue; }
    if (!current) open(title || 'Presentación');
    for (const text of b.type === 'h2' ? [b.text] : split(b.text)) {
      const full = current.items.length >= MAX_ITEMS || (current.items.length && current.size + text.length > MAX_CHARS);
      if (full) open(current.title);
      current.items.push({ type: b.type === 'h2' ? 'sub' : b.type === 'bullet' ? 'bullet' : 'text', text });
      current.size += text.length;
    }
  }
  return slides.map(({ size, ...s }) => s);
}

const list = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v : '');
export function fromPortfolio(data) {
  const p = data.profile || {};
  const blocks = [];
  const section = (name, items) => { if (items.length) blocks.push({ type: 'h1', text: name }, ...items.map((text) => ({ type: 'bullet', text }))); };
  if (str(p.summary) && !/^Escribe aquí/.test(p.summary)) blocks.push({ type: 'h1', text: 'Sobre mí' }, { type: 'p', text: p.summary });
  const byCategory = new Map();
  for (const s of list(data.skills)) if (str(s.name)) byCategory.set(str(s.category) || 'Otras', [...(byCategory.get(str(s.category) || 'Otras') || []), s.name]);
  section('Habilidades', [...byCategory].map(([c, names]) => c + ': ' + names.join(', ')));
  const named = (items, extra) => list(items).map((i) => [str(i.name) || str(i.title) || str(i.role), extra(i)].filter(Boolean).join(': ')).filter(Boolean);
  section('Proyectos', named(data.projects, (i) => str(i.description)));
  section('Experiencia', named(data.experience, (i) => str(i.company) || str(i.organization)));
  section('Certificados', named(data.certificates, (i) => str(i.issuer)));
  section('Cursos', named(data.courses, (i) => str(i.issuer)));
  return fromBlocks(blocks, { title: str(p.name) || 'Mi portafolio', subtitle: str(p.role) });
}
