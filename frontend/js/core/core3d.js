// Nucleo 3D de JONY (Three.js alojado en /vendor). Si WebGL no esta disponible o falla,
// se queda el nucleo 2D (SVG) y el diagnostico lo muestra como aviso.
import { byId, reducedMotion, withTimeout } from './dom.js';
import { bus } from './bus.js';
import { report } from './registry.js';
import { buildScene } from './core3d-scene.js';

export async function init(container) {
  const canvas = byId('core3d');
  const attrs = { antialias: true, alpha: true };
  const gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs);
  if (!gl) throw new Error('WebGL no está disponible: se usa el núcleo 2D');

  const THREE = await withTimeout(import('/vendor/three/three.module.min.js'), 10000, 'La carga de Three.js');
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

  const world = buildScene(THREE);
  const still = reducedMotion();
  const pointer = { x: 0, y: 0 };
  let state = 'idle';
  let raf = 0;
  let last = 0;
  let t = 0;
  let alive = true;

  const draw = () => renderer.render(world.scene, world.camera);

  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    world.camera.aspect = w / h;
    world.camera.updateProjectionMatrix();
    draw();
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;
    t += dt;
    world.update(dt, t, state, pointer);
    draw();
    raf = requestAnimationFrame(frame);
  }

  function run() {
    if (still || raf || document.hidden || !alive) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function fallback(reason) {
    alive = false;
    pause();
    container.classList.remove('core--3d');
    canvas.hidden = true;
    report('core3d', 'Núcleo 3D', 'frontend/js/core/core3d.js', 'warn', reason);
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback('Se perdió el contexto WebGL; se usa el núcleo 2D');
  });
  window.addEventListener('pointermove', (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : run()));
  bus.on('core-state', (next) => {
    state = next;
    if (still && alive) { world.update(0.3, t, state, pointer); draw(); }
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(container);
  window.addEventListener('resize', resize);

  container.classList.add('core--3d');
  canvas.hidden = false;
  resize();
  run();
}
