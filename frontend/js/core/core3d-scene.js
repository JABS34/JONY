// Escena 3D del nucleo de JONY. No importa Three.js: recibe THREE por parametro,
// asi se puede probar sin navegador.
export const STATE_COLORS = { idle: 0x35e0ff, listening: 0x4cf2b0, thinking: 0xffb347, speaking: 0xbff6ff };
const SPEED = { idle: 0.25, listening: 0.55, thinking: 1.7, speaking: 0.75 };
const RING_RADII = [1.25, 1.5, 1.78];
const RING_TILT = [[1.2, 0.2], [0.4, 1.1], [0.9, -0.5]];

export function buildScene(THREE, { particleCount = 700, random = Math.random } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
  camera.position.set(0, 0, 5.2);

  const group = new THREE.Group();
  scene.add(group);

  const tinted = []; // materiales que cambian de color segun el estado
  const target = new THREE.Color(STATE_COLORS.idle);
  const tintMat = (MaterialClass, opts) => {
    const m = new MaterialClass({ color: new THREE.Color(STATE_COLORS.idle), ...opts });
    tinted.push(m);
    return m;
  };

  const ico = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.95, 2),
    tintMat(THREE.MeshBasicMaterial, { wireframe: true, transparent: true, opacity: 0.35, depthWrite: false })
  );
  group.add(ico);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 32), new THREE.MeshBasicMaterial({ color: 0xe6fbff }));
  group.add(core);

  const haloMat = tintMat(THREE.MeshBasicMaterial, {
    transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 32), haloMat);
  group.add(halo);

  const rings = RING_RADII.map((radius, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.012, 8, 160),
      tintMat(THREE.MeshBasicMaterial, { transparent: true, opacity: 0.75, depthWrite: false })
    );
    ring.rotation.x = RING_TILT[i][0];
    ring.rotation.y = RING_TILT[i][1];
    group.add(ring);
    return ring;
  });

  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(2 * random() - 1);
    const r = 1.6 + random() * 0.28;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(
    particleGeo,
    tintMat(THREE.PointsMaterial, {
      size: 0.035, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    })
  );
  group.add(particles);

  let speed = SPEED.idle;

  function update(dt, t, state = 'idle', pointer = { x: 0, y: 0 }) {
    const s = SPEED[state] === undefined ? 'idle' : state;
    speed += (SPEED[s] - speed) * Math.min(1, dt * 3);

    target.setHex(STATE_COLORS[s]);
    const colorK = Math.min(1, dt * 4);
    for (const m of tinted) m.color.lerp(target, colorK);

    ico.rotation.y += dt * speed * 0.45;
    ico.rotation.x += dt * speed * 0.22;
    rings.forEach((ring, i) => {
      ring.rotation.z += dt * speed * (0.5 + 0.25 * i) * (i % 2 ? -1 : 1);
      ring.rotation.x += dt * speed * 0.08;
    });
    particles.rotation.y += dt * (0.04 + speed * 0.08);

    let pulse = 1 + 0.03 * Math.sin(t * 1.6);
    if (s === 'speaking') pulse += 0.09 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1));
    else if (s === 'listening') pulse += 0.05 * (0.5 + 0.5 * Math.sin(t * 4.2));
    else if (s === 'thinking') pulse += 0.04 * Math.sin(t * 7);
    core.scale.setScalar(pulse);
    halo.scale.setScalar(pulse * 1.08);
    haloMat.opacity = 0.16 + (s === 'speaking' ? 0.14 : s === 'listening' ? 0.08 : 0);

    const follow = Math.min(1, dt * 2);
    group.rotation.y += (pointer.x * 0.35 - group.rotation.y) * follow;
    group.rotation.x += (pointer.y * 0.25 - group.rotation.x) * follow;
  }

  function dispose() {
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) [].concat(obj.material).forEach((m) => m.dispose());
    });
  }

  return { scene, camera, group, update, dispose };
}
