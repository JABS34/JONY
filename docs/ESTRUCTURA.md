# Estructura de JONY y dónde buscar cada error

Regla: **una carpeta = una responsabilidad**. Si algo falla, el panel **Diagnóstico**
(botón arriba a la derecha o decir "Oye JONY, estado del sistema") te dice el archivo exacto.

## Backend (`backend/`)
| Archivo | Qué hace | Si falla… |
|---|---|---|
| `server.js` | Arma el servidor y sirve la página | No abre `http://localhost:3000` |
| `config.js` | Puerto, hosts permitidos | Puerto ocupado → `set PORT=3100` |
| `middleware/security.js` | Cabeceras de seguridad, límite de peticiones, host/método | Error 421/405/429 |
| `routes/health.js` | `/api/health` (¿está vivo el servidor?) | "Servidor: sin conexión" |
| `routes/portfolio.js` | `/api/portfolio` (lee `data/portfolio.json`) | Portafolio no carga |
| `data/portfolio.json` | **Tus datos del portafolio** (edítalo aquí) | Error de formato: revisa comas y comillas |

## Frontend (`frontend/`)
### Núcleo (`js/core/`)
| Archivo | Qué hace |
|---|---|
| `main.js` (en `js/`) | Arranque: inicia cada pieza y la registra |
| `boot.js` | Animación de arranque (muestra la carga real) |
| `assistant.js` | Lo que JONY escribe y dice; saludo según la hora |
| `intents.js` | **Registro central de órdenes**: texto y voz usan las mismas reglas |
| `speech.js` | Voz de JONY (síntesis) |
| `sound.js` | Sonidos |
| `focus.js` | Estado del modo concentración |
| `core3d.js` / `core3d-scene.js` | Núcleo 3D (Three.js): carga y escena. Si falla, queda el núcleo 2D |
| `particles.js` | Fondo de partículas |
| `hud.js` | Reloj, estado del sistema, botones de la barra superior |
| `panels.js` | Abrir/cerrar paneles |
| `moduleLoader.js` | **Lista de módulos**; uno roto no tumba a los demás |
| `registry.js` | Registro de estados y errores (lo lee el diagnóstico) |

### Voz (`js/voice/`)
| Archivo | Qué hace |
|---|---|
| `wake.js` | Detecta "Oye JONY" y separa la orden (funciones puras) |
| `recognizer.js` | Reconocimiento de voz del navegador: reinicio automático, pausa, errores |
| `voice-controller.js` | Botón del micrófono, estados visibles, envío de órdenes |

### Módulos (`js/modules/` y `js/portfolio/`)
`commands.js` (órdenes básicas y campo de texto) · `quick-actions.js` (botones) ·
`focus-mode.js` (modo concentración) · `help.js` (lista de comandos) ·
`diagnostics.js` (diagnóstico) · `portfolio/portfolio.js` (portafolio).

### Estilos (`css/`)
`core/base.css` · `core/hud.css` · `core/boot.css` · `core/panels.css` · `core/responsive.css` · `voice/voice.css`

### Librerías (`vendor/`)
`three/` — Three.js r170 alojado localmente (sin CDN, por seguridad).

## Cómo agregar una orden nueva (texto y voz a la vez)
En cualquier módulo, dentro de `init()`:
```js
registerIntent({
  id: 'mi-orden', group: 'Mi grupo', title: 'Qué hace',
  patterns: [/\b(palabra1|sinonimo2)\b/],   // texto sin acentos ni mayúsculas
  examples: ['Ejemplo de frase'],
  run: ({ called }) => say('Hecho.', { called }),
});
```
Aparece sola en el panel "Comandos" y funciona escrita o por voz.

## Cómo agregar un módulo
1. Crear `frontend/js/modules/<nombre>.js` que exporte `init()`.
2. Añadir una línea en `MANIFEST` de `js/core/moduleLoader.js`.
3. Aparecerá solo en el diagnóstico, con su archivo y su estado.

## Revisar todo antes de usar
- `npm install` (la primera vez, incluye las herramientas de prueba).
- `npm run check` → sintaxis, imports, ids del HTML, JSON y reglas de seguridad.
- `npm run smoke` → prueba el servidor y sus defensas.
- `npm test` → todo lo anterior + `tests/` (voz, pantalla completa simulada, escena 3D).
- `node tests/run-all.js study` → solo las pruebas cuyo nombre contiene «study».

## Pruebas (`tests/`)
`unit/wake.test.js` (palabra de activación) · `unit/scene.test.js` (escena 3D con Three.js real) ·
`runtime/base.test.js` (página completa) · `runtime/voice.test.js` (micrófono y voz simulados).


---
## Fase 4: Agenda (`backend/planner/`, `backend/routes/planner.js`, `frontend/js/planner/`)

### Backend
| Archivo | Qué hace | Si falla… |
|---|---|---|
| `backend/planner/json-file.js` | Archivo JSON con escritura atómica y en serie | Datos que no se guardan |
| `backend/planner/validate.js` | Reglas de fechas, horas, ids y límites | Error 400 al guardar |
| `backend/planner/store.js` | Tareas, recordatorios y hábitos (`backend/data/planner.json`) | Agenda vacía o con error |
| `backend/planner/search.js` | Buscador (agenda, notas y portafolio) | Búsquedas sin resultados |
| `backend/routes/planner.js` | API `/api/planner`, `/api/tasks`, `/api/reminders`, `/api/habits`, `/api/search` | «No pude cargar tu agenda» |

### Frontend (`frontend/js/planner/`)
| Archivo | Qué hace |
|---|---|
| `state.js` | Estado compartido de la agenda y llamadas al servidor |
| `dates.js` | **Fechas y horas habladas** («mañana a las 5 de la tarde», «en 10 minutos», «el lunes») |
| `nlu.js` | Sacar títulos de una frase y buscar «la tarea del informe» por palabras |
| `habits-logic.js` | Rachas y progreso semanal |
| `report.js` | Texto del resumen del día |
| `tasks.js` · `reminders.js` · `habits.js` · `done.js` | Órdenes de voz/texto (cada una en su módulo) |
| `reminders.js` | Además: el reloj que dispara las alarmas, la alarma y «posponer» |
| `morning.js` | Resumen del día al entrar y «qué tengo hoy» |
| `search.js` | Buscador y su panel |
| `planner-panel.js` | Panel «Mi día» con pestañas (tareas y recordatorios) |
| `habits-view.js` · `calendar-view.js` | Pestañas de hábitos (rachas, tira de 28 días) y calendario (se cargan al abrirlas) |

Cada función de la agenda es un módulo aparte en `moduleLoader.js`: si uno falla, el Diagnóstico dice cuál y los demás siguen.

### Pruebas nuevas
`unit/planner-logic.test.js` (fechas, títulos, rachas, resumen) · `unit/planner-store.test.js` (almacén) ·
`integration/planner-api.test.js` (API, seguridad, buscador) · `runtime/planner.test.js` (página completa: voz/texto, alarma, panel, calendario).

---
## Fase 5: Estudio (`backend/study/`, `backend/routes/study.js`, `frontend/js/study/`)

### Backend
| Archivo | Qué hace | Si falla… |
|---|---|---|
| `backend/ai/task.js` | Peticiones puntuales a la IA (texto o JSON), con un reintento | «La IA respondió con un formato…» |
| `backend/routes/helpers.js` | Cuerpos estrictos, límite de peticiones a la IA y errores comunes | Error 400/429 en estudio |
| `backend/study/bank/*.json` | **Preguntas y tarjetas por materia** (edítalas aquí) | Aviso «se ignoraron N elementos» al arrancar |
| `backend/study/bank.js` | Lee el banco y baraja | Quiz sin preguntas |
| `backend/study/validate.js` | Reglas de preguntas y tarjetas (banco e IA) | Preguntas rechazadas |
| `backend/study/generator.js` | IA primero, banco como respaldo; resúmenes | No genera quiz |
| `backend/study/local-summary.js` | Resumen sin IA | Resumen local pobre |
| `backend/study/store.js` | Materias libres, cronómetro, sesiones y resultados (`backend/data/study.json`) | Tiempo o resultados perdidos |

### Frontend (`frontend/js/study/`)
| Archivo | Qué hace |
|---|---|
| `study-panel.js` | Panel y pestañas (usa `core/tab-panel.js`, reutilizable) |
| `practice.js` · `practice-view.js` | Práctica en curso (voz y clic) · su pantalla |
| `session.js` | Motor del quiz y las tarjetas (puro) |
| `parse.js` | Entender materia, tema, cantidad y respuestas habladas |
| `summary.js` | Resúmenes |
| `timer.js` · `time-view.js` · `totals.js` | Cronómetro · su pantalla · cuentas |
| `stats-view.js` | Pestaña y órdenes de estadística |
| `stats/` | Cálculos puros: `descriptive`, `counting`, `distributions`; `numbers` lee números y `ask` entiende la frase |

`core/voice-capture.js` permite escuchar sin repetir «Oye JONY» mientras dura un quiz.

### Pruebas nuevas
`unit/study-stats.test.js` · `unit/study-logic.test.js` · `integration/study-api.test.js` · `runtime/study.test.js`

---
## Fase 6: Documentos y código

### Backend
| Archivo | Qué hace | Si falla… |
|---|---|---|
| `backend/routes/docs.js` · `backend/docs/service.js` | Resumir por partes, corregir y preparar tareas con IA | «Falta el texto…» o resumen local |
| `backend/docs/template.js` | Estructura guiada de la tarea sin IA | Tarea vacía |
| `backend/routes/code.js` · `backend/code/service.js` | Explicar, buscar errores, mejorar y diagramas con IA | Error 400/503 en Código |

### Documentos (`frontend/js/docs/`)
| Archivo | Qué hace |
|---|---|
| `docs-panel.js` | Panel, pestañas y órdenes |
| `files-view.js` · `read-file.js` · `summarize.js` · `chunks.js` | Pestaña de resumir · leer PDF/Word/texto · resumir por partes · cortar el texto |
| `editor-view.js` · `draft.js` · `export.js` | Editor · borrador guardado · descarga |
| `dictation.js` · `dictation-text.js` | Dictado y sus órdenes · signos hablados (puro) |
| `homework-view.js` | Tarea ULEAM y datos de portada |
| `model.js` | Títulos, portada y formatos |
| `docx-write.js` · `zip.js` · `pdf-write.js` · `pdf-metrics.js` | Crear Word y PDF sin librerías externas |

### Código (`frontend/js/code/`)
| Archivo | Qué hace |
|---|---|
| `code-panel.js` · `assist-view.js` · `diagram-view.js` | Panel y órdenes · Programador · Diagramas |
| `local-check.js` · `reply.js` | Revisión sin IA · separar texto y código de la respuesta |
| `diagram/parse.js` · `layout.js` · `svg.js` | Pasos a grafo · colocación · dibujo, SVG y PNG |

También: `core/download.js` (descargas), `css/docs/docs.css` y `vendor/pdfjs/` (lector de PDF de Mozilla, local; se carga solo al abrir un PDF).

### Pruebas nuevas
`unit/docs-logic.test.js` · `unit/code-logic.test.js` · `integration/docs-api.test.js` · `runtime/docs.test.js`

---
## Fase 7: HUD y extras

### Backend
| Archivo | Qué hace | Si falla… |
|---|---|---|
| `backend/backup/store.js` | Crea, revisa y restaura respaldos (`backend/data/respaldos/`) | «Ese archivo no es un respaldo…» |
| `backend/routes/backup.js` | API `/api/backup`; solo importar admite hasta 6 MB | Error 400/404/413 |

### Herramientas (`frontend/js/tools/`)
| Archivo | Qué hace |
|---|---|
| `tools-panel.js` | Panel y pestañas |
| `pomodoro.js` · `pomodoro-view.js` · `pomodoro-logic.js` | Reloj y órdenes · pantalla · fases (puro) |
| `calc-view.js` · `calc/parser.js` · `calc/words.js` | Pantalla y orden · resolver sin `eval` · de frase a expresión |
| `convert-view.js` · `convert.js` | Pantalla y orden · unidades y bases (puro) |
| `backup.js` · `backup-view.js` | Órdenes con confirmación · pantalla |

### Presentación y gestos
| Archivo | Qué hace |
|---|---|
| `present/present.js` · `present/slides.js` | Diapositivas en pantalla · de documento o portafolio a diapositivas |
| `gestures/gestures.js` · `gestures-view.js` | Encender, apagar y qué hace cada gesto · pantalla |
| `gestures/camera.js` · `gestures/detector.js` | Cámara reducida a 32 × 24 en gris · detector de movimiento (puro) |

Estilos: `css/tools/tools.css`.

### Pruebas nuevas
`unit/tools-logic.test.js` · `integration/backup-api.test.js` · `runtime/tools.test.js`

---
## Fase 8: revisión final
- `scripts/commands-doc.js` (`npm run comandos`): escribe en el README la lista de comandos a partir del registro real.
- `runtime/commands.test.js`: comprueba que cada ejemplo llega a su propia orden, que las preguntas normales no se confunden con órdenes y que la lista del README está al día. **Si agregas una orden, ejecuta `npm run comandos`.**
