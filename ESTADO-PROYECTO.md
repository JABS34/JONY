# Estado del proyecto JONY

**Último punto completado:** Fase 8 (revisión final). El plan de 8 fases está completo.
**Siguiente paso:** probarlo en tu PC con tu micrófono, tu cámara y tu clave de IA. Queda para más adelante instalarlo como app (PWA).

| Fase | Estado |
|---|---|
| 1. Base, arranque, HUD, portafolio | Hecha |
| 2. Voz y núcleo 3D | Hecha |
| 3. Cerebro IA | Hecha |
| 4. Agenda | Hecha |
| 5. Estudio | Hecha |
| 6. Documentos y código | Hecha |
| 7. HUD y extras | Hecha |
| 8. Revisión final | Hecha |

## Cómo retomar
1. `npm install` y `npm test` (todo debe salir en verde).
2. Lee `README.md` (qué hace) y `docs/ESTRUCTURA.md` (dónde está cada cosa).
3. Sigue con «Siguiente paso». Una cosa a la vez; al cerrarla: pruebas, `npm audit`, README, ESTRUCTURA, este archivo y el zip.

## Sin probar de verdad
- Micrófono y voz reales: las pruebas los simulan. Falta usarlo en Chrome o Edge con tu micrófono.
- La IA real: las pruebas usan un servidor que la imita, porque aquí no hay clave.
- El 3D se vio en un Chromium sin tarjeta gráfica; el rendimiento en tu PC puede ser distinto.
- Los Word se abrieron con LibreOffice, no con Microsoft Word.
- Los gestos se probaron en Chromium con un video simulado de una mano, no con una cámara real.
- `INICIAR.bat` no se ejecutó en Windows; el servidor sí se probó desde el zip con una instalación limpia.
