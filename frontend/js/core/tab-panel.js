// Panel con pestanas reutilizable (estudio, documentos, codigo): dibuja, conserva lo escrito y el foco,
// y si una pestana falla muestra el archivo culpable sin romper el resto.
import { byId, el } from './dom.js';
import { bus } from './bus.js';
import * as panels from './panels.js';
import { logError } from './registry.js';

// tabs: [{ id, label, file, load: () => import(...) }]; cada modulo exporta render(ctx) -> nodos
export function createTabPanel({ name, tabs, before }) {
  const panelId = 'panel-' + name;
  const bar = byId(name + '-tabs');
  const body = byId(name + '-body');
  let current = tabs[0].id;
  let isOpen = false;
  let queued = false;
  let ticks = [];
  let turn = 0;

  function paintTabs() {
    bar.replaceChildren(...tabs.map((t, i) => {
      const selected = t.id === current;
      return el('button', {
        class: 'tab', text: t.label,
        attrs: { type: 'button', role: 'tab', id: name + '-tab-' + t.id, 'aria-selected': String(selected), 'aria-controls': name + '-body', tabindex: selected ? 0 : -1 },
        on: {
          click: () => setTab(t.id),
          keydown: (e) => {
            const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            setTab(tabs[(next + tabs.length) % tabs.length].id);
            document.getElementById(name + '-tab-' + current).focus({ preventScroll: true });
          },
        },
      });
    }));
  }

  // El foco vuelve al mismo control (data-key). Si ese control ya no existe, va al titulo del contenido.
  function restoreFocus(key) {
    if (!key) return;
    const same = Array.from(body.querySelectorAll('[data-key]')).find((n) => n.dataset.key === key && !n.disabled);
    const target = same || body.querySelector('.btn-primary:not([disabled])') || body;
    target.focus({ preventScroll: true });
  }

  async function render() {
    const mine = ++turn;
    const tab = tabs.find((t) => t.id === current);
    let nodes;
    const nextTicks = [];
    try {
      if (before) await before();
      const mod = await tab.load();
      if (mine !== turn) return; // mientras cargaba se pidio otro dibujo
      nodes = mod.render({ rerender: schedule, onTick: (fn) => nextTicks.push(fn) });
    } catch (err) {
      if (mine !== turn) return;
      logError(tab.file, err && err.message);
      nodes = [el('p', { class: 'error-text', attrs: { role: 'alert' }, text: 'No pude mostrar esta pestaña (' + tab.file + '): ' + ((err && err.message) || 'error desconocido') })];
    }
    const active = document.activeElement;
    const key = active && body.contains(active) ? active.dataset.key : null;
    const caret = key && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    const scroll = body.scrollTop;
    body.setAttribute('aria-labelledby', name + '-tab-' + current);
    body.replaceChildren(...nodes.filter(Boolean));
    ticks = nextTicks;
    body.scrollTop = scroll;
    restoreFocus(key);
    if (caret && document.activeElement.dataset.key === key && document.activeElement.setSelectionRange) document.activeElement.setSelectionRange(...caret);
  }

  function schedule() {
    if (!isOpen || queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; render(); });
  }

  function setTab(id) {
    if (tabs.some((t) => t.id === id)) current = id;
    paintTabs();
    body.scrollTop = 0;
    return render();
  }

  bus.on('panel-closed', () => { isOpen = false; ticks = []; });
  setInterval(() => { if (isOpen && !document.hidden) for (const fn of ticks) fn(); }, 1000);

  return {
    schedule,
    open(tab) {
      panels.open(panelId);
      isOpen = true;
      return setTab(tab || current);
    },
    current: () => tabs.find((t) => t.id === current),
  };
}
