'use strict';
// Buscador: tareas, recordatorios, habitos, notas (recuerdos de JONY) y portafolio. Funcion pura.
const MAX_RESULTS = 30;

function fold(text) {
  return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function tokensOf(query) {
  return fold(query).split(/[^a-z0-9ñ]+/).filter(Boolean).slice(0, 6);
}

function str(v) {
  return typeof v === 'string' ? v : '';
}

function search({ query, planner, facts = [], portfolio = {} }) {
  const tokens = tokensOf(query);
  if (!tokens.length) return [];
  const out = [];
  const add = (type, title, detail, haystack, id) => {
    if (out.length >= MAX_RESULTS || !title) return;
    const text = fold(haystack || title);
    if (tokens.every((t) => text.includes(t))) out.push({ type, id: id || null, title: str(title).slice(0, 200), detail: str(detail).slice(0, 200) });
  };

  for (const t of planner.tasks || []) add('tarea', t.title, (t.done ? 'Hecha' : 'Pendiente') + (t.due ? ' · ' + t.due : ''), t.title, t.id);
  for (const r of planner.reminders || []) add('recordatorio', r.text, r.at, r.text, r.id);
  for (const h of planner.habits || []) add('habito', h.name, 'Meta: ' + h.goal + ' días por semana', h.name, h.id);
  for (const f of facts) add('nota', f.text, '', f.text, f.id);

  const p = portfolio.profile || {};
  if (p.name) add('portafolio', p.name, str(p.role), [p.name, p.role, p.summary].map(str).join(' '));
  for (const s of portfolio.skills || []) add('portafolio', str(s.name), 'Habilidad', str(s.name) + ' ' + str(s.category));
  for (const x of portfolio.projects || []) {
    const tech = Array.isArray(x.technologies) ? x.technologies.map(str).join(' ') : str(x.technologies);
    add('portafolio', str(x.title), 'Proyecto', [x.title, x.description, tech].map(str).join(' '));
  }
  for (const c of portfolio.certificates || []) add('portafolio', str(c.title), 'Certificado · ' + str(c.issuer), str(c.title) + ' ' + str(c.issuer));
  for (const c of portfolio.courses || []) add('portafolio', str(c.title), 'Curso · ' + str(c.issuer), str(c.title) + ' ' + str(c.issuer));
  for (const e of portfolio.experience || []) add('portafolio', str(e.role), 'Experiencia · ' + str(e.company), [e.role, e.company, e.description].map(str).join(' '));
  return out;
}

module.exports = { search, fold, MAX_RESULTS };
