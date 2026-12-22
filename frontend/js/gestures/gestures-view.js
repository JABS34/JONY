// Pestana "Gestos".
import { el } from '../core/dom.js';
import { button } from '../study/ui.js';
import * as gestures from './gestures.js';
import { preview } from './camera.js';

const HELP = [
  ['Deslizar a la izquierda', 'Diapositiva o pestaña siguiente'], ['Deslizar a la derecha', 'Diapositiva o pestaña anterior'],
  ['Subir o bajar la mano', 'Desplaza el panel abierto'], ['Tapar la cámara un segundo', 'JONY se calla y cierra el panel'],
];

export function render() {
  const s = gestures.get();
  return [
    el('p', { text: 'Mueve la mano frente a la cámara, a unos 50 centímetros, con un movimiento claro y luego quédate quieto un momento.' }),
    el('div', { class: 'row-actions' }, [
      button(s.on ? 'Apagar la cámara' : s.starting ? 'Esperando permiso…' : 'Activar gestos', () => (s.on ? gestures.stop() : gestures.start()), { primary: true, attrs: { 'data-key': 'gest-toggle', 'aria-pressed': String(s.on), ...(s.starting ? { disabled: '' } : {}) } }),
    ]),
    s.error ? el('p', { class: 'error-text', text: s.error, attrs: { role: 'alert' } }) : null,
    s.on ? el('div', { class: 'camera-box' }, [preview(), el('p', { class: 'result-big', text: s.last || 'Haz un gesto para probar', attrs: { role: 'status' } })]) : null,
    el('dl', { class: 'gesture-help' }, HELP.map(([g, what]) => el('div', {}, [el('dt', { text: g }), el('dd', { text: what })]))),
    el('p', { class: 'muted', text: 'La imagen se reduce a 32 × 24 puntos y se analiza en tu navegador. No se graba ni sale de tu computadora. La cámara se apaga al cerrar la página o cuando se lo pidas.' }),
  ];
}
