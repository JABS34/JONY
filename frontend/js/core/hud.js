// Panel de sistema (reloj, estado) y botones de la barra superior.
import { byId } from './dom.js';
import { bus } from './bus.js';
import * as sound from './sound.js';
import * as focus from './focus.js';
import * as registry from './registry.js';
import { say, openModule } from './assistant.js';

function formatter(options) {
  try {
    return new Intl.DateTimeFormat('es-EC', options);
  } catch {
    return new Intl.DateTimeFormat('es', options);
  }
}

export function init() {
  const time = byId('clock-time');
  const date = byId('clock-date');
  const core = byId('core');
  const timeFmt = formatter({ hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const dateFmt = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const tick = () => {
    const now = new Date();
    time.textContent = timeFmt.format(now);
    date.textContent = dateFmt.format(now);
  };
  tick();
  setInterval(() => { if (!document.hidden) tick(); }, 1000);

  // Estado del nucleo: hablando/escribiendo > pensando > escuchando > reposo.
  const flags = { speaking: false, typing: false, thinking: false, 'ai-thinking': false, listening: false };
  const refresh = () => {
    const thinking = flags.thinking || flags['ai-thinking'];
    const state = flags.speaking || flags.typing ? 'speaking' : thinking ? 'thinking' : flags.listening ? 'listening' : 'idle';
    for (const name of ['speaking', 'thinking', 'listening']) core.classList.toggle(name, state === name);
    bus.emit('core-state', state);
  };
  for (const name of Object.keys(flags)) {
    bus.on(name, (value) => { flags[name] = Boolean(value); refresh(); });
  }

  // Boton de sonido.
  const soundBtn = byId('btn-sound');
  const paintSound = () => {
    const muted = sound.isMuted();
    soundBtn.textContent = muted ? 'Sonido: silenciado' : 'Sonido: activado';
    soundBtn.setAttribute('aria-pressed', String(muted));
  };
  soundBtn.addEventListener('click', () => {
    const muted = sound.toggleMuted();
    if (!muted) sound.play('ping');
    say(muted ? 'Voz y sonidos silenciados.' : 'Voz y sonidos activados.', { voice: !muted });
  });
  bus.on('mute-changed', paintSound);
  paintSound();

  // Boton de modo concentracion.
  const focusBtn = byId('btn-focus');
  const paintFocus = () => {
    const on = focus.isOn();
    focusBtn.textContent = on ? 'Concentración: activa' : 'Concentración: apagada';
    focusBtn.setAttribute('aria-pressed', String(on));
  };
  focusBtn.addEventListener('click', () => {
    const on = focus.toggle();
    say(on ? 'Modo concentración activado. Solo hablaré cuando me llames.' : 'Modo concentración desactivado.', { voice: false });
  });
  bus.on('focus-changed', paintFocus);
  paintFocus();

  byId('btn-diag').addEventListener('click', () => openModule('open-diagnostics'));
  byId('btn-help').addEventListener('click', () => openModule('open-help'));
  byId('btn-memory').addEventListener('click', () => openModule('open-memory'));

  // Estado del sistema en el panel izquierdo.
  const comp = byId('stat-components');
  const server = byId('stat-server');
  const paint = () => {
    const items = registry.all().filter((i) => i.id !== 'server');
    const ok = items.filter((i) => i.status === 'ok').length;
    const bad = items.filter((i) => i.status === 'error').length;
    comp.textContent = ok + ' de ' + items.length + ' listos';
    comp.dataset.state = bad ? 'error' : ok === items.length ? 'ok' : 'warn';
    const s = registry.all().find((i) => i.id === 'server');
    server.textContent = !s ? 'Comprobando…' : s.status === 'ok' ? 'En línea' : 'Sin conexión';
    server.dataset.state = !s ? 'warn' : s.status === 'ok' ? 'ok' : 'error';
  };
  registry.onChange(paint);
  paint();
}
