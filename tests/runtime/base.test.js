'use strict';
// Pagina completa en jsdom contra el servidor real: arranque, saludo, ordenes escritas, paneles y degradaciones.
const { openPage, makeReporter, sleep } = require('../helpers/harness');

const r = makeReporter('runtime/base');

async function scenario({ tag, serverUp }) {
  const p = await openPage({ reduced: true, serverUp });
  const { d, w } = p;
  const esc = () => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  r.ok(tag + ': arranca', w.__JONY_READY__ === true, 'no arranco en 15s');
  r.ok(tag + ': boot removido y sin pantalla de error', !d.getElementById('boot') && d.getElementById('fatal').hidden);
  r.ok(tag + ': 10 botones rapidos', d.querySelectorAll('#quick-list button').length === 10, d.querySelectorAll('#quick-list button').length);
  await sleep(150);
  r.ok(tag + ': saludo completo con nombre', /Soy JONY\. ¿Qué se le ofrece hoy\?$/.test(p.say()) && p.say().includes('Jonathan'), p.say());
  r.ok(tag + ': estado del servidor', d.getElementById('stat-server').textContent === (serverUp ? 'En línea' : 'Sin conexión'));

  p.type('qué hora es'); await sleep(60);
  r.ok(tag + ': hora', /^Son las \d{2}:\d{2}/.test(p.say()), p.say());
  r.ok(tag + ': eco del usuario', d.getElementById('user-line').textContent === 'Tú: qué hora es');
  p.type('qué día es hoy'); await sleep(60);
  r.ok(tag + ': fecha', /^Hoy es /.test(p.say()), p.say());
  p.type('<img src=x onerror=alert(1)>'); await sleep(60);
  r.ok(tag + ': entrada hostil no crea HTML', d.querySelectorAll('#user-line img').length === 0 && d.getElementById('user-line').textContent.includes('<img'));
  r.ok(tag + ': comando desconocido', (serverUp ? /Todavía no entiendo/ : /No pude consultar el estado de la IA/).test(p.say()), p.say());
  p.type('quiero estudiar'); await sleep(60);
  r.ok(tag + ': «quiero estudiar» abre el panel de estudio', !p.byId('panel-study').hidden && /Modo estudio: practicar/.test(p.say()), p.say());
  esc();
  p.type('repite eso'); await sleep(60);
  r.ok(tag + ': repite lo ultimo que dijo JONY', /Modo estudio/.test(p.say()), p.say());

  p.type('ver portafolio'); await sleep(serverUp ? 600 : 300);
  const pf = d.getElementById('panel-portfolio');
  r.ok(tag + ': panel portafolio abre', !pf.hidden);
  const body = d.getElementById('portfolio-body').textContent;
  if (serverUp) {
    r.ok(tag + ': portafolio con perfil y habilidades', body.includes('Jonathan Alexander') && body.includes('JavaScript') && body.includes('Aún no hay proyectos'), body.slice(0, 100));
    r.ok(tag + ': enlaces seguros', [...d.querySelectorAll('#portfolio-body a')].every((a) => a.rel.includes('noopener') && /^https?:/.test(a.href)));
  } else {
    r.ok(tag + ': portafolio muestra error claro', /No pude cargar el portafolio/.test(body), body.slice(0, 100));
  }
  r.ok(tag + ': fondo inerte con panel abierto', d.getElementById('stage').inert === true);
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(50);
  r.ok(tag + ': Escape cierra el panel', pf.hidden && d.getElementById('stage').inert === false);

  d.getElementById('btn-diag').click(); await sleep(200);
  r.ok(tag + ': diagnostico abre', !d.getElementById('panel-diag').hidden);
  const rows = [...d.querySelectorAll('#diag-body tbody tr')].map((x) => x.textContent);
  r.ok(tag + ': diagnostico lista 41 componentes', rows.length === 41, rows.length);
  const warns = rows.filter((x) => x.includes('Aviso')).length;
  r.ok(tag + ': 4 avisos esperados (sonido, particulas, nucleo 3D, IA sin clave)', warns === 4, warns);
  r.ok(tag + ': diagnostico nombra archivos', d.getElementById('diag-body').textContent.includes('frontend/js/core/core3d.js'));
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(50);

  p.type('silencio'); await sleep(60);
  r.ok(tag + ': silencio', /silenciados/.test(p.say()) && /silenciado/.test(d.getElementById('btn-sound').textContent), p.say());
  p.type('activar voz'); await sleep(60);
  r.ok(tag + ': activar voz', /activados/.test(p.say()) && /activado/.test(d.getElementById('btn-sound').textContent), p.say());
  r.ok(tag + ': sin errores de JS no controlados', p.errors.length === 0, p.errors.join(' | '));
  await p.close();
}

(async () => {
  await scenario({ tag: 'con servidor', serverUp: true });
  await scenario({ tag: 'sin servidor', serverUp: false });

  // Animacion de arranque real (sin movimiento reducido): debe terminar sola.
  const p = await openPage({ reduced: false });
  r.ok('arranque animado termina solo', p.w.__JONY_READY__ === true);
  await p.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
