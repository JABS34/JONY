// Pestana "Calculadora" y orden «cuanto es…».
import { el } from '../core/dom.js';
import { bus } from '../core/bus.js';
import { say } from '../core/assistant.js';
import { registerIntent } from '../core/intents.js';
import { button } from '../study/ui.js';
import { fmt } from '../study/stats/numbers.js';
import { calculate } from './calc/parser.js';
import { hasCalcPrefix, speechToExpression } from './calc/words.js';

const KEYS = [['7', '8', '9', '÷', '('], ['4', '5', '6', '×', ')'], ['1', '2', '3', '−', '^'], ['0', ',', '%', '+', '√'], ['sin', 'cos', 'tan', 'π', '!']];
const INSERT = { '÷': '/', '×': '*', '−': '-', '√': 'sqrt(', 'π': 'pi', sin: 'sin(', cos: 'cos(', tan: 'tan(' };
const NAMES = { '÷': 'entre', '×': 'por', '−': 'menos', '√': 'raíz cuadrada', 'π': 'pi', '^': 'elevado a', '%': 'por ciento', '!': 'factorial', '(': 'abre paréntesis', ')': 'cierra paréntesis', ',': 'coma decimal', '+': 'más' };
const s = { text: '', error: '', history: [], ans: 0 };

// Grados: sin(30°) o sin(30) en radianes, como en cualquier lenguaje de programacion.
const pretty = (e) => e.replace(/\*/g, '×').replace(/\//g, '÷').replace(/sqrt/g, '√').replace(/\bpi\b/g, 'π');

export function solve(expression) {
  const r = calculate(expression, { ans: s.ans });
  s.ans = r.value;
  s.error = '';
  s.history.unshift({ expression: pretty(expression), value: r.value });
  s.history.length = Math.min(s.history.length, 12);
  bus.emit('tools-changed');
  return r.value;
}

function submit() {
  if (!s.text.trim()) return;
  try { const v = solve(speechToExpression(s.text)); s.text = String(v).replace('.', ','); } catch (err) { s.error = err.message; }
  bus.emit('tools-changed');
}

export function render() {
  const input = el('input', { class: 'calc-input', attrs: { type: 'text', maxlength: 200, autocomplete: 'off', placeholder: '0', 'aria-label': 'Operación', 'data-key': 'calc-input' }, on: { input: () => { s.text = input.value; } } });
  input.value = s.text;
  const press = (k) => {
    const at = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
    const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : at;
    const add = INSERT[k] || k;
    input.value = input.value.slice(0, at) + add + input.value.slice(end);
    s.text = input.value;
    input.setSelectionRange(at + add.length, at + add.length);
  };
  // El boton no roba el foco: asi el cursor queda donde estabas escribiendo.
  const keep = (b) => { b.addEventListener('mousedown', (e) => e.preventDefault()); return b; };
  return [
    el('form', { class: 'calc', on: { submit: (e) => { e.preventDefault(); submit(); } } }, [
      input,
      s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
      el('div', { class: 'keypad' }, KEYS.flat().map((k) => keep(button(k, () => press(k), { attrs: NAMES[k] ? { 'aria-label': NAMES[k] } : {} })))),
      el('div', { class: 'row-actions' }, [
        el('button', { class: 'btn btn-primary', text: 'Calcular', attrs: { type: 'submit', 'data-key': 'calc-go' } }),
        button('Borrar', () => { s.text = ''; s.error = ''; bus.emit('tools-changed'); }, { attrs: { 'data-key': 'calc-clear' } }),
      ]),
    ]),
    s.history.length ? el('ul', { class: 'calc-history', attrs: { 'aria-label': 'Últimos resultados' } }, s.history.map((h) => el('li', {}, [el('span', { class: 'muted', text: h.expression + ' = ' }), el('strong', { text: fmt(h.value) })]))) : null,
    el('p', { class: 'muted', text: 'Las funciones trigonométricas usan radianes; para grados escribe sin(30°) o di «seno de 30 grados». «ans» es el último resultado.' }),
  ];
}

// Solo es una operacion si se entiende completa; si no, la frase sigue su camino (por ejemplo, a la IA).
function read(original) {
  const expression = speechToExpression(original);
  try {
    const r = calculate(expression, { ans: s.ans });
    return r.operations > 0 || (hasCalcPrefix(original) && /\d/.test(expression)) ? { expression } : null;
  } catch (err) {
    // "cuanto es 5 entre 0": hay numeros y signos, asi que el aviso es de la calculadora.
    return hasCalcPrefix(original) && /^[\d\s+\-*/^().,%!°a-z]+$/.test(expression) && !/No conozco|No entiendo/.test(err.message) && /[+\-*/^%!]|sqrt|log|ln|tan/.test(expression) ? { expression, error: err.message } : null;
  }
}

export function init() {
  registerIntent({
    id: 'calc', group: 'Herramientas', title: 'Hacer cuentas', priority: 45, maxWords: 40, when: (clean, original) => /\d|\b(?:un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|cien|mil|pi|raiz)/.test(clean) && Boolean(read(original)),
    patterns: [/./],
    examples: ['Cuánto es 15 por ciento de 80', 'Raíz cuadrada de 144 más 5', '25 por 4 menos 10'],
    run: ({ text, called }) => {
      const { expression, error } = read(text);
      if (error) return say(error, { called });
      return say(pretty(expression) + ' = ' + fmt(solve(expression)), { called });
    },
  });
}
