// Memoria de JONY: recordar y olvidar por voz o texto, y el panel para verla y borrarla.
import { byId, el, withTimeout } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent, normalize } from '../core/intents.js';
import * as panels from '../core/panels.js';
import * as api from '../core/api.js';
import * as state from '../ai/state.js';
import { setPersonality } from '../ai/personality.js';
import { alignNormalize } from '../voice/wake.js';

const CONFIRM_MS = 15000;
const MAX_FACT = 200;
let pending = null; // confirmacion en espera: { until, run }

const pendingActive = () => Boolean(pending && Date.now() < pending.until);
const panelOpen = () => !byId('panel-memory').hidden;

function errorText(err) {
  return err && err.message ? err.message : 'Algo salió mal.';
}

function extractFact(text) {
  const aligned = alignNormalize(text);
  const m = /^\s*(?:recuerda|acuerdate|memoriza|guarda en tu memoria)\s+(?:de\s+)?(?:que\s+)?/.exec(aligned);
  if (!m) return '';
  const source = text.length === aligned.length ? text : aligned;
  return source.slice(m[0].length).replace(/[\s.,;:!¡?¿]+$/, '').trim();
}

function askConfirm(question, run, called) {
  pending = { until: Date.now() + CONFIRM_MS, run };
  const spoken = say(question, { called });
  if (called) bus.emit('expect-reply');
  return spoken;
}

async function facts() {
  return (await api.get('/api/memory')).facts;
}

// ---------- Panel ----------
function section(title, children) {
  return el('section', { class: 'pf-section' }, [el('h3', { text: title }), ...children]);
}

function personalitySection(s) {
  const options = s.personalities.map((p) =>
    el('label', { class: 'option' }, [
      el('input', {
        attrs: { type: 'radio', name: 'personality', value: p.id, 'data-key': 'p-' + p.id, ...(p.id === s.personality ? { checked: '' } : {}) },
        on: { change: () => setPersonality(p.id, false).then(render) },
      }),
      el('span', {}, [el('strong', { text: p.name }), el('span', { class: 'muted', text: ' — ' + p.description })]),
    ])
  );
  return section('Personalidad', options.length ? options : [el('p', { class: 'muted', text: 'No pude cargar las personalidades.' })]);
}

function aiSection(s) {
  const status = !s.loaded
    ? 'No pude consultar el estado de la IA.'
    : !s.configured
      ? 'Sin clave: estoy en modo local. Agrega tu clave en el archivo .env (mira el README).'
      : 'Conectada con el modelo ' + s.model + '.';
  const box = el('input', {
    attrs: { type: 'checkbox', id: 'ai-toggle', 'data-key': 'ai-toggle', ...(s.ai ? { checked: '' } : {}), ...(!s.configured ? { disabled: '' } : {}) },
    on: { change: (e) => state.update({ ai: e.target.checked }).then(render).catch((err) => say(errorText(err))) },
  });
  return section('Inteligencia artificial', [
    el('p', { class: 'muted', text: status }),
    el('label', { class: 'option' }, [box, el('span', { text: 'Usar la IA para conversar' })]),
  ]);
}

function factsSection(list, onError) {
  const items = list.length
    ? el('ul', { class: 'facts' }, list.slice().reverse().map((f) =>
        el('li', {}, [
          el('span', { text: f.text }),
          el('button', {
            class: 'btn btn-small', text: 'Olvidar',
            attrs: { type: 'button', 'aria-label': 'Olvidar: ' + f.text, 'data-key': 'f-' + f.id },
            on: { click: async () => { try { await api.send('DELETE', '/api/memory/facts/' + f.id); } catch (err) { onError(errorText(err)); } await render(); } },
          }),
        ])
      ))
    : el('p', { class: 'muted', text: 'Todavía no me has pedido recordar nada. Prueba con «recuerda que…».' });

  const input = el('input', { attrs: { type: 'text', id: 'fact-input', maxlength: MAX_FACT, placeholder: 'Por ejemplo: mi materia favorita es estadística', 'data-key': 'fact-input' } });
  const msg = el('p', { class: 'error-text', attrs: { role: 'alert' } });
  const form = el('form', {
    class: 'cmd',
    attrs: { autocomplete: 'off' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        try {
          const res = await api.send('POST', '/api/memory/facts', { text });
          input.value = '';
          if (res.duplicate) msg.textContent = 'Eso ya lo recordaba.';
          else { await render(); }
        } catch (err) { msg.textContent = errorText(err); }
      },
    },
  }, [
    el('label', { class: 'sr-only', text: 'Agregar un recuerdo', attrs: { for: 'fact-input' } }),
    input,
    el('button', { class: 'btn btn-primary', text: 'Recordar', attrs: { type: 'submit' } }),
  ]);
  return section('Lo que recuerdo', [items, form, msg]);
}

function conversationSection(count) {
  return section('Conversación guardada', [
    el('p', { class: 'muted', text: count ? count + ' mensajes guardados para continuar donde lo dejamos.' : 'No hay conversación guardada.' }),
    el('button', {
      class: 'btn', text: 'Olvidar la conversación', attrs: { type: 'button', 'data-key': 'forget-chat', ...(count ? {} : { disabled: '' }) },
      on: { click: async () => { try { await api.send('DELETE', '/api/memory/conversation'); } catch { /* se re-dibuja igual */ } await render(); } },
    }),
  ]);
}

function dangerSection() {
  const button = el('button', { class: 'btn btn-danger', text: 'Olvidar todo', attrs: { type: 'button', 'data-key': 'forget-all' } });
  let armed = 0;
  let timer = 0;
  button.addEventListener('click', async () => {
    if (!armed) {
      armed = 1;
      button.textContent = '¿Seguro? Pulsa otra vez para borrar todo';
      timer = setTimeout(() => { armed = 0; button.textContent = 'Olvidar todo'; }, 5000);
      return;
    }
    clearTimeout(timer);
    try { await api.send('DELETE', '/api/memory'); } catch { /* se re-dibuja igual */ }
    await render();
  });
  return section('Borrar', [button]);
}

async function render() {
  const body = byId('memory-body');
  const key = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : '';
  body.setAttribute('aria-busy', 'true');
  let data;
  try {
    data = await api.get('/api/memory');
    await state.refresh();
  } catch (err) {
    body.replaceChildren(el('p', { class: 'error-text', text: 'No pude cargar la memoria: ' + errorText(err) }));
    body.removeAttribute('aria-busy');
    return;
  }
  const s = state.get();
  const notice = el('p', { class: 'error-text', attrs: { role: 'alert' } });
  body.replaceChildren(
    personalitySection(s),
    aiSection(s),
    factsSection(data.facts, (m) => { notice.textContent = m; }),
    notice,
    conversationSection(data.conversationCount),
    dangerSection(),
    el('p', { class: 'muted', text: 'Todo se guarda en tu computadora (backend/data/memory.json). Con la IA activa, tu mensaje, la conversación reciente y estos recuerdos se envían a Anthropic para generar la respuesta. No guardo contraseñas ni números de tarjeta.' })
  );
  body.removeAttribute('aria-busy');
  if (key) {
    const again = body.querySelector('[data-key="' + key.replace(/"/g, '') + '"]');
    if (again && !again.disabled) again.focus({ preventScroll: true });
  }
}

function openPanel() {
  panels.open('panel-memory');
  return render();
}

// ---------- Ordenes ----------
export function init() {
  bus.on('open-memory', openPanel);

  registerIntent({
    id: 'remember', group: 'Memoria', title: 'Recordar algo', priority: 44,
    patterns: [/^(recuerda|acuerdate|memoriza|guarda en tu memoria)\b/],
    examples: ['Recuerda que mi materia favorita es estadística', 'Memoriza que entrego el informe el viernes'],
    run: async ({ text, called }) => {
      const fact = extractFact(text);
      if (!fact) return say('¿Qué quieres que recuerde? Di, por ejemplo: «recuerda que mi materia favorita es estadística».', { called });
      if (fact.length > MAX_FACT) return say('Es demasiado largo. Resúmelo en menos de ' + MAX_FACT + ' caracteres.', { called });
      try {
        const res = await api.send('POST', '/api/memory/facts', { text: fact });
        state.refresh();
        if (panelOpen()) render();
        return say(res.duplicate ? 'Eso ya lo recordaba.' : 'Anotado: ' + res.fact.text + '.', { called });
      } catch (err) {
        return say(errorText(err), { called });
      }
    },
  });

  registerIntent({
    id: 'recall', group: 'Memoria', title: 'Ver lo que recuerdo', priority: 44, maxWords: 9,
    patterns: [
      /\b(que recuerdas|que sabes de mi|que te acuerdas|que has recordado|que tienes en tu memoria)\b/,
      /\b(muestra|muestrame|ver|abre|abrir|ensename)\b.*\b(memoria|recuerdos)\b/,
      /^(tu memoria|mi memoria|memoria|recuerdos)$/,
    ],
    examples: ['Qué recuerdas de mí', 'Muéstrame tu memoria'],
    run: async ({ called }) => {
      let list;
      try { list = (await facts()).slice().reverse(); } catch (err) { return say(errorText(err), { called }); }
      openPanel();
      if (!list.length) return say('Todavía no me has pedido recordar nada. Prueba con «recuerda que…».', { called });
      if (list.length <= 5) {
        return say('Recuerdo ' + list.length + (list.length === 1 ? ' cosa: ' : ' cosas: ') + list.map((f) => f.text).join('; ') + '.', { called });
      }
      return say('Recuerdo ' + list.length + ' cosas. Las más recientes: ' + list.slice(0, 3).map((f) => f.text).join('; ') + '. El resto está en pantalla.', { called });
    },
  });

  registerIntent({
    id: 'forget-all', group: 'Memoria', title: 'Olvidar todo (pide confirmación)', priority: 48, maxWords: 9,
    patterns: [/\b(olvida todo|olvidalo todo|olvida todo lo que sabes|borra (toda )?(tu )?memoria|borra todo lo que recuerdas|reinicia tu memoria)\b/],
    examples: ['Olvida todo', 'Borra tu memoria'],
    run: ({ called }) => askConfirm('¿Seguro que quieres que olvide todo? Di «sí» para confirmar o «no» para cancelar.', async () => {
      try {
        await api.send('DELETE', '/api/memory');
        state.refresh();
        if (panelOpen()) render();
        return say('Listo, olvidé todo lo que recordaba y nuestra conversación.', { called });
      } catch (err) {
        return say(errorText(err), { called });
      }
    }, called),
  });

  registerIntent({
    id: 'forget-chat', group: 'Memoria', title: 'Olvidar la conversación', priority: 46, maxWords: 8,
    patterns: [/\b(olvida|borra|reinicia)\b.*\b(conversacion|charla|chat)\b/, /\b(empecemos de nuevo|empezar de nuevo|nueva conversacion|conversacion nueva)\b/],
    examples: ['Olvida la conversación', 'Empecemos de nuevo'],
    run: async ({ called }) => {
      try {
        await api.send('DELETE', '/api/memory/conversation');
        state.refresh();
        if (panelOpen()) render();
        return say('Listo, empezamos una conversación nueva.', { called });
      } catch (err) {
        return say(errorText(err), { called });
      }
    },
  });

  registerIntent({
    id: 'forget-fact', group: 'Memoria', title: 'Olvidar un recuerdo', priority: 44,
    patterns: [/^(olvida|olvidate de|olvidate|borra de tu memoria)\b/],
    examples: ['Olvida lo de estadística', 'Olvida que entrego el viernes'],
    run: async ({ text, called }) => {
      const aligned = alignNormalize(text);
      const m = /^\s*(?:olvida|olvidate|borra de tu memoria)\s+(?:de\s+)?(?:que\s+|lo de\s+|lo que\s+)?/.exec(aligned);
      const topic = normalize(m ? aligned.slice(m[0].length) : '');
      if (!topic) return say('¿Qué quieres que olvide? Por ejemplo: «olvida lo de estadística».', { called });
      let list;
      try { list = await facts(); } catch (err) { return say(errorText(err), { called }); }
      const words = topic.split(' ').filter((w) => w.length > 3);
      let hits = list.filter((f) => normalize(f.text).includes(topic));
      if (!hits.length && words.length) hits = list.filter((f) => { const t = normalize(f.text); return words.every((w) => t.includes(w)); });
      if (!hits.length) return say('No encontré nada sobre eso en mi memoria.', { called });
      if (hits.length > 1) {
        openPanel();
        return say('Encontré ' + hits.length + ' recuerdos parecidos. Elige en pantalla cuál olvidar.', { called });
      }
      try {
        await api.send('DELETE', '/api/memory/facts/' + hits[0].id);
        state.refresh();
        if (panelOpen()) render();
        return say('Olvidado: ' + hits[0].text + '.', { called });
      } catch (err) {
        return say(errorText(err), { called });
      }
    },
  });

  // Respuestas a una confirmacion pendiente (solo activas unos segundos).
  registerIntent({
    id: 'confirm-yes', group: 'Memoria', title: 'Confirmar', priority: 100, maxWords: 4, when: pendingActive,
    patterns: [/^(si|sii|claro|confirmo|confirmado|dale|adelante|borralo|hazlo|de acuerdo)\b/],
    examples: ['Sí'],
    run: async () => { const p = pending; pending = null; return p.run(); },
  });
  registerIntent({
    id: 'confirm-no', group: 'Memoria', title: 'Cancelar', priority: 100, maxWords: 4, when: pendingActive,
    patterns: [/^(no|nop|cancela|cancelar|mejor no|espera)\b/],
    examples: ['No'],
    run: ({ called }) => { pending = null; return say('De acuerdo, no borro nada.', { called }); },
  });
}
