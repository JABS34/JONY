'use strict';
// Construye la escena 3D con el Three.js real (sin pantalla) y la anima en todos los estados.
const path = require('path');
const Module = require('module');
const esbuild = require('esbuild');
const { makeReporter } = require('../helpers/harness');

function loadEsm(file) {
  const code = esbuild.buildSync({ entryPoints: [file], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
  const m = new Module(file);
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(code, file);
  return m.exports;
}

const FRONT = path.resolve(__dirname, '../../frontend');
const THREE = loadEsm(path.join(FRONT, 'vendor/three/three.module.min.js'));
const { buildScene, STATE_COLORS } = loadEsm(path.join(FRONT, 'js/core/core3d-scene.js'));
const r = makeReporter('core3d-scene.js');

let world;
try { world = buildScene(THREE); r.ok('construye la escena', true); } catch (e) { r.ok('construye la escena', false, e.message); r.finish(); }

r.ok('Three.js es r170', THREE.REVISION === '170', THREE.REVISION);
r.ok('camara delante de la escena', world.camera.position.z > 3);
r.ok('tiene 7 hijos (ico, nucleo, halo, 3 anillos, particulas)', world.group.children.length === 7, world.group.children.length);

const points = world.group.children.find((c) => c.isPoints);
const pos = points.geometry.getAttribute('position');
let maxR = 0; let allFinite = true;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
  if (![x, y, z].every(Number.isFinite)) allFinite = false;
  maxR = Math.max(maxR, Math.hypot(x, y, z));
}
r.ok('particulas finitas', allFinite);
const halfTan = Math.tan((world.camera.fov * Math.PI) / 360);
const z = world.camera.position.z;
const projected = maxR / Math.sqrt(z * z - maxR * maxR); // borde aparente con perspectiva
r.ok('todo cabe en el encuadre (' + projected.toFixed(3) + ' < ' + halfTan.toFixed(3) + ')', projected < halfTan * 0.97, projected + ' vs ' + halfTan);

try {
  let t = 0;
  for (const state of ['idle', 'listening', 'thinking', 'speaking', 'estado-raro', 'idle']) {
    for (let i = 0; i < 120; i++) { t += 0.016; world.update(0.016, t, state, { x: Math.sin(t), y: Math.cos(t) }); }
  }
  r.ok('anima todos los estados sin errores', true);
} catch (e) { r.ok('anima todos los estados sin errores', false, e.message); }
world.update(0, 0, 'idle', { x: 0, y: 0 });
r.ok('dt=0 no produce NaN', Number.isFinite(world.group.rotation.y) && Number.isFinite(world.group.children[1].scale.x));

const ico = world.group.children[0];
for (let i = 0; i < 400; i++) world.update(0.016, i * 0.016, 'thinking', { x: 0, y: 0 });
const want = new THREE.Color(STATE_COLORS.thinking);
r.ok('el color converge al del estado', Math.abs(ico.material.color.r - want.r) < 0.02 && Math.abs(ico.material.color.g - want.g) < 0.02);

try { world.dispose(); r.ok('dispose libera recursos', true); } catch (e) { r.ok('dispose libera recursos', false, e.message); }
r.finish();
