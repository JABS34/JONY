// Camara para gestos: imagen diminuta en gris, analizada en memoria. Nada se graba ni se envia.
import { HEIGHT, WIDTH, createDetector } from './detector.js';

const FRAME_MS = 50;
export const ERRORS = {
  NotAllowedError: 'No tengo permiso para usar la cámara. Permítela en el candado de la barra de direcciones y vuelve a intentarlo.',
  NotFoundError: 'No encuentro una cámara conectada.',
  NotReadableError: 'Otro programa está usando la cámara. Ciérralo y vuelve a intentarlo.',
};

let stream = null;
let timer = 0;
let turn = 0;
// Este video nunca entra en la pagina: si se quitara de ella (al cambiar de pestana), el navegador lo pausaria.
const video = document.createElement('video');
video.muted = true;
video.playsInline = true;

// Vista para la pantalla, aparte del analisis.
export function preview() {
  const view = document.createElement('video');
  view.muted = true;
  view.playsInline = true;
  view.autoplay = true;
  view.className = 'camera-preview';
  view.setAttribute('aria-label', 'Vista de tu cámara');
  view.srcObject = stream;
  return view;
}

export const isOn = () => Boolean(stream);

export function stop() {
  turn++;
  clearInterval(timer);
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
  video.srcObject = null;
}

export async function start({ onGesture, onLost }) {
  if (stream) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Tu navegador no permite usar la cámara aquí.');
  const mine = ++turn;
  let got;
  try {
    got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 24 }, facingMode: 'user' } });
  } catch (err) {
    throw new Error(ERRORS[err && err.name] || 'No pude encender la cámara.');
  }
  if (mine !== turn) { for (const t of got.getTracks()) t.stop(); return; } // se apago mientras pedia permiso
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) { for (const t of got.getTracks()) t.stop(); throw new Error('Este navegador no puede analizar la imagen.'); }
  stream = got;
  got.getVideoTracks()[0].addEventListener('ended', () => { if (stream === got) { stop(); onLost(); } });
  video.srcObject = got;
  await video.play().catch(() => {});
  if (mine !== turn) return;
  const detect = createDetector();
  let last = -1;
  timer = setInterval(() => {
    if (document.hidden || video.readyState < 2 || video.currentTime === last) return;
    last = video.currentTime;
    ctx.drawImage(video, 0, 0, WIDTH, HEIGHT);
    const { data } = ctx.getImageData(0, 0, WIDTH, HEIGHT);
    const gray = new Uint8Array(WIDTH * HEIGHT);
    for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8;
    const gesture = detect(gray, performance.now());
    if (gesture) onGesture(gesture);
  }, FRAME_MS);
}
