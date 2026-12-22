// Pestana "Estadistica": elige el calculo, escribe los datos y ve el procedimiento paso a paso.
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { parseList, parseNumber } from './stats/numbers.js';
import { describe } from './stats/descriptive.js';
import { combinations, factorial, permutations, simpleProbability } from './stats/counting.js';
import { bayes, binomial, normal } from './stats/distributions.js';
import { isStatsRequest, parseStats } from './stats/ask.js';
import { StatsError } from './stats/errors.js';
import { button, field, select } from './ui.js';

// Cada calculo: campos del formulario y como se ejecuta con sus valores ya convertidos.
const OPS = {
  descriptive: { label: 'Descriptiva (media, mediana, desviación…)', fields: [['data', 'Datos', '4, 8, 6, 5, 3']], run: (v) => describe(v.data) },
  factorial: { label: 'Factorial', fields: [['n', 'n', '5']], run: (v) => factorial(v.n) },
  permutations: { label: 'Permutaciones (importa el orden)', fields: [['n', 'n (total)', '10'], ['r', 'r (elegidos)', '3']], run: (v) => permutations(v.n, v.r) },
  combinations: { label: 'Combinaciones (no importa el orden)', fields: [['n', 'n (total)', '10'], ['r', 'r (elegidos)', '3']], run: (v) => combinations(v.n, v.r) },
  probability: { label: 'Probabilidad simple', fields: [['favorable', 'Casos favorables', '3'], ['total', 'Casos posibles', '6']], run: (v) => simpleProbability(v.favorable, v.total) },
  binomial: {
    label: 'Binomial', fields: [['n', 'n (ensayos)', '10'], ['p', 'p (éxito)', '0,5'], ['k', 'k (éxitos)', '3'], ['mode', 'Quiero', null, [['exact', 'exactamente k'], ['atMost', 'como máximo k'], ['atLeast', 'al menos k']]]],
    run: (v) => binomial(v.n, v.p, v.k, v.mode),
  },
  normal: {
    label: 'Normal', fields: [['mean', 'Media μ', '70'], ['sd', 'Desviación σ', '10'], ['kind', 'Probabilidad de que X sea', null, [['less', 'menor que a'], ['greater', 'mayor que a'], ['between', 'entre a y b']]], ['a', 'a', '80'], ['b', 'b (solo «entre»)', '90']],
    run: (v) => normal(v.mean, v.sd, v.kind, v.a, v.b),
  },
  bayes: { label: 'Teorema de Bayes', fields: [['prior', 'P(A)', '1%'], ['sens', 'P(B|A)', '99%'], ['falsePos', 'P(B|no A)', '5%']], run: (v) => bayes(v.prior, v.sens, v.falsePos) },
};

let op = 'descriptive';
const inputs = {}; // op -> { campo: texto escrito }
let outcome = null; // { op, result } | { op, error }

function convert(id, raw) {
  const values = {};
  for (const [key, label, , options] of OPS[id].fields) {
    const text = String(raw[key] ?? (options ? options[0][0] : '')).trim();
    if (options) { values[key] = text; continue; }
    if (key === 'data') {
      const { values: list, bad } = parseList(text);
      if (bad.length) throw new StatsError('No entiendo este dato: «' + bad[0].slice(0, 20) + '». Escribe solo números separados por comas o espacios.');
      values.data = list;
      continue;
    }
    if (id === 'normal' && key === 'b' && values.kind !== 'between') continue;
    values[key] = parseNumber(text);
    if (!Number.isFinite(values[key])) throw new StatsError('Falta un número válido en «' + label + '».');
  }
  return values;
}

function solve(id, values) {
  try {
    outcome = { op: id, result: OPS[id].run(values) };
  } catch (err) {
    if (!(err instanceof StatsError)) throw err;
    outcome = { op: id, error: err.message };
  }
  return outcome;
}

export function render({ rerender }) {
  const raw = (inputs[op] = inputs[op] || {});
  const controls = OPS[op].fields.map(([key, label, placeholder, options]) => {
    if (options) return field(label, select(options, raw[key], { 'data-key': 'st-' + op + '-' + key }, (v) => { raw[key] = v; }));
    const node = el('input', { attrs: { type: 'text', maxlength: key === 'data' ? 4000 : 20, inputmode: key === 'data' ? 'text' : 'decimal', placeholder, 'data-key': 'st-' + op + '-' + key }, on: { input: () => { raw[key] = node.value; } } });
    node.value = raw[key] || '';
    return field(label, node);
  });
  const submit = (e) => {
    e.preventDefault();
    try { solve(op, convert(op, raw)); } catch (err) {
      if (!(err instanceof StatsError)) throw err;
      outcome = { op, error: err.message };
    }
    rerender();
    say(outcome.error || outcome.result.spoken);
  };
  const out = outcome && outcome.op === op ? outcome : null;
  return [
    field('¿Qué quieres calcular?', select(Object.entries(OPS).map(([id, o]) => [id, o.label]), op, { 'data-key': 'st-op' }, (v) => { op = v; rerender(); })),
    el('form', { class: 'form-grid', attrs: { autocomplete: 'off' }, on: { submit } }, [
      ...controls,
      el('button', { class: 'btn btn-primary', text: 'Resolver paso a paso', attrs: { type: 'submit', 'data-key': 'st-go' } }),
    ]),
    out && out.error ? el('p', { class: 'error-text', text: out.error, attrs: { role: 'alert' } }) : null,
    out && out.result ? el('section', { class: 'pf-section' }, [
      el('h3', { text: out.result.title }),
      el('dl', { class: 'stat-results' }, out.result.result.map(([k, v]) => el('div', {}, [el('dt', { text: k }), el('dd', { text: v })]))),
      el('ol', { class: 'steps' }, out.result.steps.map((s) => el('li', {}, [el('strong', { text: s.label }), el('span', { text: s.text })]))),
      button('Explicar en voz alta', () => say(out.result.steps.map((s) => s.label + '. ' + s.text).join('. '), { called: true }), { small: true }),
    ]) : null,
    el('p', { class: 'muted', text: 'También por voz: «combinaciones de 10 en 3», «media de 4, 8 y 6», «binomial con 10 ensayos, probabilidad 0,5 y 3 éxitos».' }),
  ];
}

function show(id) { if (OPS[id]) op = id; }

const OP_WORDS = [[/\bfactorial/, 'factorial'], [/\bpermutacion/, 'permutations'], [/\bcombinacion/, 'combinations'], [/\bbinomial/, 'binomial'], [/\bnormal/, 'normal'], [/\bbayes/, 'bayes'], [/\bprobabilidad/, 'probability']];

export function init() {
  registerIntent({
    id: 'stats-solve', group: 'Estudio', title: 'Resolver estadística y probabilidad paso a paso', priority: 45, maxWords: 40,
    when: (clean, original) => isStatsRequest(original), patterns: [/./],
    examples: ['Combinaciones de 10 en 3', 'Media de 4, 8, 6 y 5', 'Bayes 1%, 99%, 5%'],
    run: ({ text, called }) => {
      const asked = parseStats(text);
      show(asked.op);
      if (!asked.values) {
        bus.emit('open-study', { tab: 'stats', quiet: true });
        return say('Me faltan números para calcular eso. Complétalos en pantalla.', { called });
      }
      const raw = (inputs[op] = {});
      for (const [k, v] of Object.entries(asked.values)) if (v !== undefined && !Number.isNaN(v)) raw[k] = Array.isArray(v) ? v.join('; ').replace(/\./g, ',') : String(v).replace('.', ',');
      const { result, error } = solve(op, asked.values);
      bus.emit('open-study', { tab: 'stats', quiet: true });
      return say(error || result.spoken, { called });
    },
  });
  registerIntent({
    id: 'stats-open', group: 'Estudio', title: 'Abrir la calculadora de estadística', priority: 29, maxWords: 6,
    patterns: [/^(?:(?:abre|abreme|muestra|ver|calcula|calcular|quiero|usa)\s+)?(?:la |el |una |un )?(?:calculadora de )?(?:estadistica|probabilidad|factorial|permutaciones|combinaciones|binomial|distribucion normal|distribucion binomial|normal|(?:teorema de )?bayes)$/],
    examples: ['Abre estadística', 'Teorema de Bayes'],
    run: ({ clean, called }) => {
      show((OP_WORDS.find(([re]) => re.test(clean)) || [null, 'descriptive'])[1]);
      bus.emit('open-study', { tab: 'stats', quiet: true });
      return say('Listo: ' + OPS[op].label.replace(/ \(.*/, '').toLowerCase() + '. Dime o escribe los datos.', { called });
    },
  });
}
