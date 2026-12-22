// Detector de gestos: mira cuanto cambia cada cuadro y hacia donde se mueve ese cambio. Funcion pura:
// recibe la imagen en grises (pequena) y no guarda ninguna, solo la anterior para comparar.
export const WIDTH = 32;
export const HEIGHT = 24;
const PIXEL = 22;          // cambio de brillo (0-255) para contar como movimiento
const MIN_AREA = 0.03;     // menos que esto es ruido
const MAX_AREA = 0.75;     // casi todo cambio a la vez: luz o camara movida
const QUIET_MS = 220;      // sin movimiento este tiempo = el gesto termino
const MAX_MS = 1100;
const MIN_MS = 90;
const COOLDOWN_MS = 900;   // para que la mano que vuelve no cuente como el gesto contrario
const DARK = 38;
const COVER_MS = 650;

export function createDetector() {
  let prev = null;
  let path = [];
  let lastMotion = 0;
  let blockedUntil = 0;
  let darkSince = 0;
  let wasLight = false;
  let covered = false;

  const finish = (now) => { path = []; blockedUntil = now + COOLDOWN_MS; };

  // Desplazamiento del centro de lo que se mueve. x se invierte: la camara ve tu derecha a su izquierda.
  function classify() {
    if (path.length < 3) return null;
    const a = path[0];
    const b = path[path.length - 1];
    const ms = b.t - a.t;
    if (ms < MIN_MS || ms > MAX_MS) return null;
    const dx = -(b.x - a.x) / WIDTH;
    const dy = (b.y - a.y) / HEIGHT;
    // Debe avanzar casi siempre en la misma direccion: agitar la mano no es deslizar.
    const steady = (key, sign) => { let ok = 0; for (let i = 1; i < path.length; i++) if ((path[i][key] - path[i - 1][key]) * sign >= -0.5) ok++; return ok / (path.length - 1) >= 0.7; };
    if (Math.abs(dx) >= 0.36 && Math.abs(dx) > 1.6 * Math.abs(dy) && steady('x', -Math.sign(dx))) return dx > 0 ? 'right' : 'left';
    if (Math.abs(dy) >= 0.36 && Math.abs(dy) > 1.6 * Math.abs(dx) && steady('y', Math.sign(dy))) return dy > 0 ? 'down' : 'up';
    return null;
  }

  // gray: Uint8Array de WIDTH*HEIGHT. -> 'left' | 'right' | 'up' | 'down' | 'cover' | null
  return function push(gray, now) {
    let sum = 0;
    let count = 0; let sx = 0; let sy = 0;
    for (let i = 0; i < gray.length; i++) {
      sum += gray[i];
      if (prev && Math.abs(gray[i] - prev[i]) > PIXEL) { count++; sx += i % WIDTH; sy += Math.floor(i / WIDTH); }
    }
    prev = gray.slice();
    const mean = sum / gray.length;

    // Tapar la camara: de imagen normal a casi negro, sostenido.
    if (mean < DARK) {
      if (!darkSince) darkSince = now;
      path = [];
      if (wasLight && !covered && now - darkSince >= COVER_MS) { covered = true; finish(now); return 'cover'; }
      return null;
    }
    if (darkSince) { darkSince = 0; finish(now); } // al destapar hay un gran cambio que no es un gesto
    if (mean > DARK * 1.4) { wasLight = true; covered = false; }

    const area = count / gray.length;
    if (now < blockedUntil) return null;
    if (area > MAX_AREA) { path = []; return null; }
    if (area >= MIN_AREA) {
      if (path.length && now - path[0].t > MAX_MS) path.shift();
      path.push({ t: now, x: sx / count, y: sy / count });
      lastMotion = now;
      return null;
    }
    if (path.length && now - lastMotion >= QUIET_MS) {
      const gesture = classify();
      if (gesture) finish(now); else path = [];
      return gesture;
    }
    return null;
  };
}
