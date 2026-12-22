'use strict';
// Todas las ordenes a la vez: cada ejemplo de la lista de comandos debe llegar a su propia orden, las variantes
// habituales tambien, y las preguntas normales deben pasar de largo hacia la IA.
const fs = require('fs');
const { openPage, makeReporter } = require('../helpers/harness');
const { withList, README } = require('../../scripts/commands-doc');

const r = makeReporter('runtime/commands');
// Solo valen en su momento (alarma sonando, quiz abierto, presentacion en curso…): se prueban en sus propios archivos.
const CONTEXTUAL = new Set(['confirm-yes', 'confirm-no', 'practice-answer', 'alarm-snooze', 'alarm-dismiss', 'dictation-stop', 'pomodoro-pause', 'pomodoro-resume', 'pomodoro-stop', 'pomodoro-skip', 'pomodoro-left', 'backup-yes', 'backup-no', 'present-stop', 'present-move', 'study-timer-pause']);

const VARIANTS = {
  'abre mis tareas': /planner|task/, 'qué hora es': /^time$/, 'ayuda': /open-help/, 'cierra': /close-panel/, 'estado del sistema': /diagnostics/, 'ver portafolio': /open-portfolio/,
  'recuérdame estudiar para el examen de estadística mañana a las 5 de la tarde': /reminder-add/, 'agrégame una tarea terminar el informe de redes': /task-add/, 'avísame en 10 minutos que saque el pan': /reminder-add/,
  'hazme un quiz de redes': /practice|quiz/, 'resumen del modelo osi': /study-summary/, 'resume el documento': /docs-summary/, 'resúmeme este pdf': /docs-summary/, 'voy a estudiar redes': /study-timer-start/, 'terminé de estudiar': /study-timer-stop/,
  'media de 4, 8, 6 y 5': /stat/, 'combinaciones de 10 en 3': /stat/, 'probabilidad binomial con 10 ensayos, probabilidad 0,5 y 3 éxitos': /stat/,
  'quiero dictar': /dictation-start/, 'escribe un documento': /dictation-start/, 'descárgalo en pdf': /doc-export/, 'guárdalo en word': /doc-export/, 'ayúdame con una tarea de la universidad': /docs-homework/, 'haz un ensayo sobre la ética profesional': /docs-homework/, 'corrige mi texto': /docs-polish/,
  'modo programador': /code-open/, 'explícame este código': /code-assist/, 'hay errores en mi código': /code-assist/, 'optimiza mi función': /code-assist/, 'hazme un diagrama de flujo de un cajero automático': /diagram-make/, 'descarga el diagrama': /diagram-save/,
  'pomodoro': /pomodoro-start/, 'empieza un pomodoro de 30 minutos': /pomodoro-start/, 'abre el pomodoro': /tools-open/, 'cuánto es 20 más 5': /^calc$/, '20 + 5': /^calc$/, 'calcula la raíz cuadrada de 16': /^calc$/, 'cuánto es 100 dólares menos 20 por ciento': null, 'cuántos centímetros son 3 metros': /^convert$/, '10 en binario': /^convert$/,
  'haz una copia de seguridad': /backup-create/, 'restaura mis datos': /backup-restore/, 'modo presentación': /present-doc/, 'presenta mi trabajo': /present-doc/, 'presenta mi portafolio': /present-portfolio/, 'activa la cámara': /gestures-on/, 'apaga los gestos': /gestures-off/,
  'apaga el micrófono': /mic-off/, 'silencio': /voice-off/, 'modo concentración': /focus-on/, 'desactiva el modo concentración': /focus-off/, 'borra la tarea de comprar pan': /task-remove|task/, 'busca redes en mis tareas': /search/,
};
const QUESTIONS = [
  'qué es una función en matemáticas', 'explícame qué es el código penal del ecuador', 'cuál es la diferencia entre tcp y udp', 'cómo se hace un buen documento de requisitos', 'quién inventó la calculadora', 'por qué el cielo es azul',
  'qué significa la palabra diagrama', 'cuánto cuesta un viaje a galápagos', 'cuántos años tiene la universidad de manabí', 'cuéntame un chiste', 'qué opinas de los respaldos en la nube', 'en qué consiste el método pomodoro', 'dame tres ideas para mi proyecto de tesis de ingeniería',
  'cómo puedo presentar mejor mis ideas en público', 'qué cámara me recomiendas comprar', 'cuánto es lo que gana un programador en ecuador', 'cómo convierto un mal día en uno bueno',
];

(async () => {
  const p = await openPage({});
  const { listIntents, matchIntent } = p.w.__INTENTS__;
  const idOf = (t) => { const m = matchIntent(t); return m ? m.intent.id : null; };
  const all = listIntents();
  r.ok('hay ordenes registradas y todas tienen titulo y ejemplo', all.length > 60 && all.every((i) => i.title && i.title !== i.id && i.examples.length), all.filter((i) => !i.examples.length || i.title === i.id).map((i) => i.id).join());
  r.ok('las ordenes contextuales existen', [...CONTEXTUAL].every((id) => all.some((i) => i.id === id)), [...CONTEXTUAL].filter((id) => !all.some((i) => i.id === id)).join());
  for (const i of all) if (!CONTEXTUAL.has(i.id)) for (const e of i.examples) { const got = idOf(e); r.ok(i.id + ': «' + e + '»', got === i.id, got); }
  for (const [t, re] of Object.entries(VARIANTS)) { const got = idOf(t); r.ok('«' + t + '»', re ? re.test(got || '') : got === null, got); }
  for (const q of QUESTIONS) { const got = idOf(q); r.ok('pregunta para la IA: «' + q + '»', got === null, got); }

  const readme = fs.readFileSync(README, 'utf8').replace(/\r\n/g, '\n');
  r.ok('la lista de comandos del README esta al dia (si no: npm run comandos)', withList(readme, all) === readme);

  // Ninguna orden tarda con textos raros o enormes (expresiones regulares lentas).
  let worst = 0; let who = '';
  for (const t of ['a '.repeat(100), '1'.repeat(200), 'haz un '.repeat(28), 'cuanto es ' + '1+'.repeat(95), 'convierte ' + '9 '.repeat(90), 'un diagrama de '.repeat(13), ' '.repeat(200) + 'x', 'dos mil '.repeat(25), 'sobre '.repeat(33)]) { const t0 = performance.now(); matchIntent(t); const ms = performance.now() - t0; if (ms > worst) { worst = ms; who = t.slice(0, 20); } }
  r.ok('ninguna frase tarda en entenderse', worst < 60, worst.toFixed(1) + ' ms ' + who);
  await p.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
