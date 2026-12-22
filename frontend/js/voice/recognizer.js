// Envoltorio del reconocimiento de voz del navegador: reinicio automatico, pausa y errores claros.
// No sabe nada de JONY; solo entrega frases finales y avisa si algo falla de forma definitiva.

export function isSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createRecognizer({ lang, onFinal, onInterim, onFatal }) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) throw new Error('Este navegador no tiene reconocimiento de voz');

  let rec = null;
  let wanted = false;   // el usuario quiere escuchar
  let paused = false;   // pausa temporal (mientras JONY habla)
  let timer = 0;
  let startedAt = 0;
  let quickEnds = 0;    // reinicios seguidos demasiado rapidos
  let netFails = 0;

  function clearTimer() {
    clearTimeout(timer);
    timer = 0;
  }

  function abortCurrent() {
    const r = rec;
    rec = null; // los eventos de una instancia vieja se ignoran
    if (r) {
      try { r.abort(); } catch { /* ya estaba detenida */ }
    }
  }

  function fatal(code) {
    wanted = false;
    clearTimer();
    abortCurrent();
    if (onFatal) onFatal(code);
  }

  function schedule(ms) {
    clearTimer();
    timer = setTimeout(begin, ms);
  }

  function build() {
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onstart = () => { if (r === rec) startedAt = Date.now(); };
    r.onresult = (event) => {
      if (r !== rec) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result && result[0] ? String(result[0].transcript || '') : '';
        if (result.isFinal) {
          netFails = 0;
          if (text.trim() && onFinal) onFinal(text.trim());
        } else {
          interim += text;
        }
      }
      if (interim.trim() && onInterim) onInterim(interim.trim());
    };
    r.onerror = (event) => {
      if (r !== rec) return;
      switch (event.error) {
        case 'not-allowed':
        case 'service-not-allowed': fatal('denied'); break;
        case 'audio-capture': fatal('no-mic'); break;
        case 'language-not-supported': fatal('lang'); break;
        case 'network':
          netFails += 1;
          if (netFails >= 3) fatal('network');
          break;
        default: break; // 'no-speech' y 'aborted' son normales: onend reinicia
      }
    };
    r.onend = () => {
      if (r !== rec || !wanted || paused) return;
      rec = null;
      const lived = Date.now() - startedAt;
      quickEnds = lived < 800 ? quickEnds + 1 : 0;
      if (quickEnds >= 6) { fatal('unstable'); return; }
      schedule(Math.min(150 * (quickEnds + 1), 1500));
    };
    return r;
  }

  function begin() {
    if (!wanted || paused || rec) return;
    rec = build();
    try {
      rec.start();
    } catch {
      rec = null;
      schedule(500);
    }
  }

  return {
    start() { wanted = true; paused = false; quickEnds = 0; netFails = 0; begin(); },
    stop() { wanted = false; clearTimer(); abortCurrent(); },
    pause() { paused = true; clearTimer(); abortCurrent(); },
    resume() { paused = false; if (wanted) schedule(80); },
    isWanted() { return wanted; },
  };
}
