// Carga cada modulo por separado: si uno falla, los demas siguen y el diagnostico dice cual.
import { CONFIG } from './config.js';
import { withTimeout } from './dom.js';
import { report } from './registry.js';

// Para agregar un modulo nuevo en una fase futura: anadelo aqui y crea su archivo.
export const MANIFEST = [
  { id: 'quick-actions', name: 'Botones rápidos',   path: 'frontend/js/modules/quick-actions.js',  load: () => import('../modules/quick-actions.js') },
  { id: 'commands',      name: 'Comandos',          path: 'frontend/js/modules/commands.js',       load: () => import('../modules/commands.js') },
  { id: 'voice',         name: 'Voz y escucha',     path: 'frontend/js/voice/voice-controller.js', load: () => import('../voice/voice-controller.js') },
  { id: 'focus-mode',    name: 'Modo concentración', path: 'frontend/js/modules/focus-mode.js',    load: () => import('../modules/focus-mode.js') },
  { id: 'ai-chat',       name: 'Cerebro de IA',     path: 'frontend/js/ai/ai-chat.js',             load: () => import('../ai/ai-chat.js') },
  { id: 'personality',   name: 'Personalidades',    path: 'frontend/js/ai/personality.js',         load: () => import('../ai/personality.js') },
  { id: 'memory',        name: 'Memoria',           path: 'frontend/js/memory/memory.js',          load: () => import('../memory/memory.js') },
  { id: 'help',          name: 'Lista de comandos', path: 'frontend/js/modules/help.js',           load: () => import('../modules/help.js') },
  { id: 'portfolio',     name: 'Portafolio',        path: 'frontend/js/portfolio/portfolio.js',    load: () => import('../portfolio/portfolio.js') },
  { id: 'diagnostics',   name: 'Diagnóstico',       path: 'frontend/js/modules/diagnostics.js',    load: () => import('../modules/diagnostics.js') },
  { id: 'planner-panel', name: 'Agenda (panel)',  path: 'frontend/js/planner/planner-panel.js', load: () => import('../planner/planner-panel.js') },
  { id: 'tasks',         name: 'Tareas',           path: 'frontend/js/planner/tasks.js',         load: () => import('../planner/tasks.js') },
  { id: 'reminders',     name: 'Recordatorios',    path: 'frontend/js/planner/reminders.js',     load: () => import('../planner/reminders.js') },
  { id: 'habits',        name: 'Hábitos',          path: 'frontend/js/planner/habits.js',        load: () => import('../planner/habits.js') },
  { id: 'done',          name: 'Marcar como hecho', path: 'frontend/js/planner/done.js',         load: () => import('../planner/done.js') },
  { id: 'morning',       name: 'Resumen del día',  path: 'frontend/js/planner/morning.js',       load: () => import('../planner/morning.js') },
  { id: 'planner-search', name: 'Buscador',        path: 'frontend/js/planner/search.js',        load: () => import('../planner/search.js') },
  { id: 'study-panel',   name: 'Estudio (panel)',  path: 'frontend/js/study/study-panel.js',     load: () => import('../study/study-panel.js') },
  { id: 'practice',      name: 'Quiz y tarjetas',  path: 'frontend/js/study/practice.js',        load: () => import('../study/practice.js') },
  { id: 'study-timer',   name: 'Tiempo de estudio', path: 'frontend/js/study/timer.js',          load: () => import('../study/timer.js') },
  { id: 'study-summary', name: 'Resúmenes',        path: 'frontend/js/study/summary.js',         load: () => import('../study/summary.js') },
  { id: 'study-stats',   name: 'Estadística',      path: 'frontend/js/study/stats-view.js',      load: () => import('../study/stats-view.js') },
  { id: 'docs-panel',    name: 'Documentos (panel)', path: 'frontend/js/docs/docs-panel.js',     load: () => import('../docs/docs-panel.js') },
  { id: 'dictation',     name: 'Dictado y descargas', path: 'frontend/js/docs/dictation.js',     load: () => import('../docs/dictation.js') },
  { id: 'code-panel',    name: 'Código y diagramas', path: 'frontend/js/code/code-panel.js',     load: () => import('../code/code-panel.js') },
  { id: 'tools-panel',   name: 'Herramientas (panel)', path: 'frontend/js/tools/tools-panel.js', load: () => import('../tools/tools-panel.js') },
  { id: 'pomodoro',      name: 'Pomodoro',         path: 'frontend/js/tools/pomodoro.js',        load: () => import('../tools/pomodoro.js') },
  { id: 'calculator',    name: 'Calculadora',      path: 'frontend/js/tools/calc-view.js',       load: () => import('../tools/calc-view.js') },
  { id: 'converter',     name: 'Conversor',        path: 'frontend/js/tools/convert-view.js',    load: () => import('../tools/convert-view.js') },
  { id: 'backup',        name: 'Respaldo',         path: 'frontend/js/tools/backup.js',          load: () => import('../tools/backup.js') },
  { id: 'present',       name: 'Presentación',     path: 'frontend/js/present/present.js',       load: () => import('../present/present.js') },
  { id: 'gestures',      name: 'Gestos',           path: 'frontend/js/gestures/gestures.js',     load: () => import('../gestures/gestures.js') },
];

export async function loadAll(log, progress) {
  let done = 0;
  log('Cargando módulos');
  await Promise.all(
    MANIFEST.map(async (mod) => {
      const t0 = performance.now();
      try {
        const loaded = await withTimeout(mod.load(), CONFIG.moduleTimeoutMs, 'La carga de ' + mod.path);
        if (typeof loaded.init !== 'function') throw new Error('El archivo no exporta init()');
        await withTimeout(Promise.resolve(loaded.init()), CONFIG.moduleTimeoutMs, 'init() de ' + mod.path);
        report(mod.id, mod.name, mod.path, 'ok', '', performance.now() - t0);
        log(mod.name, 'ok');
      } catch (err) {
        const message = err && err.message ? err.message : 'Error desconocido';
        report(mod.id, mod.name, mod.path, 'error', message, performance.now() - t0);
        log(mod.name + ': falló', 'err');
      } finally {
        done += 1;
        progress(0.15 + (done / MANIFEST.length) * 0.65);
      }
    })
  );
}
