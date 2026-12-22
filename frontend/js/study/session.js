// Motor de una practica (quiz o tarjetas). Logica pura: sin pantalla, sin voz y sin servidor.
const LETTER = ['A', 'B', 'C', 'D'];

export function createSession({ subject, kind, items, source, notice = '', topic = '' }) {
  let index = 0;
  let correct = 0;
  let answered = null;  // quiz: { choice, ok }; tarjetas: { ok }
  let revealed = false; // tarjetas
  const missed = [];

  const mark = (ok) => { if (ok) correct += 1; else missed.push(items[index]); };

  return {
    subject, kind, source, notice, topic, items,
    get index() { return index; },
    get total() { return items.length; },
    get correct() { return correct; },
    get answered() { return answered; },
    get revealed() { return revealed; },
    get finished() { return index >= items.length; },
    get item() { return items[index] || null; },
    get missed() { return missed.slice(); },

    // choice: 0..3, o -1 si no sabe. Una segunda respuesta a la misma pregunta no cuenta.
    answer(choice) {
      if (kind !== 'quiz' || answered || index >= items.length) return null;
      answered = { choice, ok: choice === items[index].answer };
      mark(answered.ok);
      return answered;
    },
    reveal() {
      if (kind !== 'cards' || index >= items.length) return false;
      revealed = true;
      return true;
    },
    grade(ok) {
      if (kind !== 'cards' || !revealed || answered || index >= items.length) return false;
      answered = { ok };
      mark(ok);
      return true;
    },
    next() {
      if (!answered) return false;
      index += 1;
      answered = null;
      revealed = false;
      return true;
    },
  };
}

const end = (s) => (/[.!?…]$/.test(s) ? s : s + '.');

export function questionSpeech(session) {
  const n = 'Pregunta ' + (session.index + 1) + ' de ' + session.total + '. ';
  if (session.kind === 'cards') return 'Tarjeta ' + (session.index + 1) + ' de ' + session.total + '. ' + end(session.item.front);
  return n + session.item.question + ' ' + session.item.options.map((o, i) => LETTER[i] + ': ' + end(o)).join(' ');
}

export function feedbackSpeech(item, answered) {
  const right = LETTER[item.answer] + ', ' + item.options[item.answer];
  return (answered.ok ? 'Correcto. ' : answered.choice < 0 ? 'Tranquilo. Era la ' + end(right) + ' ' : 'No. Era la ' + end(right) + ' ') + end(item.why);
}

export function finalSpeech(session) {
  const { correct, total, kind } = session;
  const ratio = correct / total;
  const tail = ratio === 1 ? '¡Perfecto!' : ratio >= 0.7 ? '¡Muy bien!' : ratio >= 0.4 ? 'Vas por buen camino; repasa las que fallaste.' : 'Conviene repasar este tema antes de otro intento.';
  return (kind === 'quiz' ? 'Terminamos. Acertaste ' : 'Terminamos. Te sabías ') + correct + ' de ' + total + '. ' + tail;
}

export { LETTER };
