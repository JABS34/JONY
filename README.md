# JONY — asistente estilo JARVIS (Fases 1 a 7)

## Cómo abrirlo en Windows
1. Instala **Node.js LTS** desde https://nodejs.org (una sola vez).
2. Descomprime esta carpeta.
3. Doble clic en **`INICIAR.bat`**. Se abre el navegador en `http://localhost:3000`.

También sirve: abrir una terminal en la carpeta y ejecutar `npm install` y luego `npm start`.
**No abras `index.html` con doble clic**: el navegador bloquea los módulos y JONY no arranca.

Usa **Chrome o Edge**: son los que tienen reconocimiento de voz.

## Qué incluye
**Fase 1:** animación de arranque con la carga real, saludo con voz, botones "¿Qué quieres hacer hoy?",
portafolio (edita `backend/data/portfolio.json`), diagnóstico, sonidos.

**Fase 2:**
- **Núcleo 3D** (Three.js) que cambia de color y movimiento según JONY esté en reposo, escuchando, pensando o hablando. Sin WebGL queda el núcleo 2D.
- **Micrófono y "Oye JONY":** pulsa el botón del micrófono y di *«Oye JONY, ver portafolio»*. También puedes decir solo *«Oye JONY»*, esperar el *«Dime»* y dar la orden.
- **Pausa anti‑eco:** el micrófono se pausa mientras JONY habla.
- **Órdenes con sinónimos**, iguales por voz y por texto. Di *«Oye JONY, ayuda»* para ver la lista completa.
- **Control de la página por voz:** abrir portafolio, diagnóstico, comandos; cerrar paneles; silenciar; apagar el micrófono.
- **Modo concentración:** sin sonidos, y JONY solo habla en voz alta si lo llamas por voz.
- Errores claros: permiso de micrófono denegado, sin micrófono, sin internet, navegador sin soporte.

## Conectar la IA (Fase 3)
JONY funciona sin IA (órdenes locales). Para que converse de verdad con Claude:
1. Consigue una clave en https://console.anthropic.com (Settings > API Keys).
2. Copia `.env.example` como `.env` (INICIAR.bat lo crea solo la primera vez) y pega la clave en `ANTHROPIC_API_KEY=`.
3. Reinicia JONY. El diagnóstico mostrará «IA (Claude)» en verde con el modelo.

La clave vive solo en el servidor (archivo `.env`, que nunca se sirve ni se sube). Opcionales en `.env`: `ANTHROPIC_MODEL`, `AI_MAX_TOKENS`, `USER_NAME`.
Lo que no es una orden corta se le pregunta a la IA. Di «desactiva la IA» (o «modo local») para que nada salga de tu computadora.
Personalidades por voz o texto: «modo Stark», «personalidad formal», «háblame como amigo».
Memoria: tus recuerdos y la conversación se guardan en `backend/data/memory.json` (solo en tu PC, sin contraseñas ni números sensibles).

## Agenda (Fase 4)
Todo se puede decir o escribir. Abre **Mi día** (botón de arriba) para verlo en pantalla: pestañas de tareas, recordatorios, hábitos y calendario.

| Quieres… | Di o escribe… |
|---|---|
| Agregar una tarea | «Agrégame una tarea: entregar el informe de redes mañana» |
| Ver tus tareas | «Qué tareas tengo», «Tareas para mañana», «Qué tengo mañana» |
| Completar algo | «Ya terminé el informe», «Ya hice ejercicio» (busca entre tareas y hábitos) |
| Borrar | «Borra la tarea de comprar pan», «Borra las tareas hechas» |
| Crear un recordatorio | «Recuérdame llamar a mamá mañana a las 5 de la tarde», «Avísame en 10 minutos que saque el pan» |
| Posponer una alarma | «Pospón 15 minutos» (o el botón); «Listo» la apaga |
| Crear un hábito | «Crea un hábito de leer 3 veces por semana» |
| Ver rachas | «Cómo van mis hábitos» |
| Resumen del día | «Qué tengo hoy» (también lo da solo la primera vez que entras cada día) |
| Buscar | «Busca redes en mis tareas», o el botón **Buscar** (tareas, recordatorios, hábitos, notas y portafolio) |

Cosas que conviene saber:
- Las alarmas **solo suenan mientras la página de JONY está abierta** (el navegador puede retrasar un minuto si la pestaña está oculta mucho rato). Si un recordatorio se pasó mientras estaba cerrada, JONY te lo cuenta al entrar, sin alarma.
- Si dices una hora sin aclarar: de 1 a 6 se entiende de la tarde; de 7 a 11, de la mañana (o de la noche si ya pasó). Para evitar dudas di «de la mañana», «de la tarde» o «de la noche».
- La alarma suena y se dice en voz alta aunque estés en modo concentración (la pediste tú); si silenciaste a JONY, solo verás el aviso en pantalla.
- Tus datos de agenda se guardan en `backend/data/planner.json`, solo en tu PC.

## Estudio (Fase 5)
Abre **Estudio** (botón de arriba) o dilo por voz. Materias: Redes, Desarrollo de software, UI/UX, Estadística y probabilidad, Ética profesional, y las libres que agregues.

| Quieres… | Di o escribe… |
|---|---|
| Un quiz | «Hazme un quiz de redes», «Quiz de 10 preguntas de ética», «Quiz de redes sobre subredes» |
| Tarjetas | «Tarjetas de UX»; luego «respuesta», «la sabía» o «no la sabía» |
| Responder sin manos | Solo la letra: «la B». También «no sé», «repite la pregunta», «termina el quiz» |
| Un resumen | «Resumen del modelo OSI» (necesita IA) o pega un texto en Estudio > Practicar > Resumen |
| Medir tu tiempo | «Voy a estudiar redes», «Pausa el cronómetro», «Reanuda el estudio», «Terminé de estudiar» |
| Ver cuánto llevas | «Cuánto he estudiado hoy», «Cuánto estudié ética esta semana» |
| Estadística paso a paso | «Media de 4, 8, 6 y 5», «Combinaciones de 10 en 3», «Bayes 1%, 99%, 5%», «Binomial con 10 ensayos, probabilidad 0,5 y 3 éxitos» |

Cosas que conviene saber:
- Con IA, las preguntas se crean al momento y se revisan antes de mostrártelas. Si la IA falla o no tienes clave, salen del **banco local** (75 preguntas y 50 tarjetas en `backend/study/bank/`, puedes agregar las tuyas).
- Las materias libres no tienen banco, así que sus preguntas necesitan la IA.
- La IA puede equivocarse: contrasta con tus apuntes antes de un examen.
- El cronómetro sigue contando aunque cierres JONY. Si lo olvidas encendido, guarda como máximo 6 horas.
- Tu historial se guarda en `backend/data/study.json`, solo en tu PC.

## Documentos (Fase 6)
Abre **Documentos** (botón de arriba) o dilo por voz.

| Quieres… | Di o escribe… |
|---|---|
| Resumir un PDF o Word | «Quiero subir un PDF», elige o arrastra el archivo y di «Resume el documento» |
| Dictar un documento | «Quiero dictar un documento titulado Informe de redes» |
| Dar formato al dictar | «título Introducción», «viñeta», «coma», «punto y aparte», «dos puntos», «borra eso», «lee lo que llevo» |
| Terminar | «Termina el dictado» |
| Descargar | «Descárgalo en Word», «Descárgalo en PDF», «Descarga el PDF» |
| Corregir (necesita IA) | «Corrige el documento», «Haz el texto más formal» |
| Una tarea de la universidad | «Ayúdame con un trabajo de la universidad sobre energía solar» |

Cosas que conviene saber:
- El navegador exige que **tú** elijas el archivo con un clic; por seguridad ninguna página puede tomarlo sola.
- Se leen PDF con texto, Word `.docx`, `.txt` y `.md` de hasta 25 MB. Un PDF escaneado (solo imágenes) o un `.doc` antiguo no se pueden leer.
- El archivo se lee en tu navegador. Con la IA activa se envía a Claude solo su texto; sin IA, el resumen se arma con las frases más importantes y no sale nada de tu PC.
- **Formato ULEAM:** según la guía PAT-04-F-019: A4, márgenes de 2,54 cm, Times New Roman 12, interlineado 1,5, texto justificado, numeración romana y luego arábiga, y referencias con sangría francesa. La guía no fija la portada; la de JONY es una propuesta.
- La IA prepara un **borrador**: marca con `[agregar fuente]` lo que debes respaldar y no inventa citas a propósito, pero revisa todo antes de entregar.
- El borrador se guarda en este navegador. Descárgalo: si borras los datos del navegador, se pierde.
- El PDF no tiene emojis ni alfabetos no latinos; JONY te avisa cuántos símbolos cambió. En Word sí se conservan.

## Código y diagramas (Fase 6)
Abre **Código** (botón de arriba) o di «Modo programador».

| Quieres… | Di o escribe… |
|---|---|
| Entender un código | Pégalo y di «Explica mi código» |
| Encontrar errores | «Busca errores en mi código» |
| Mejorarlo | «Mejora mi código» |
| Un diagrama | «Haz un diagrama de pedir datos, validar, luego guardar» |
| Guardarlo | «Descarga el diagrama» (PNG) o el botón SVG |

- «Buscar errores» incluye una revisión rápida sin IA (cierres que faltan, `=` por `==`, claves escritas en el código, inyección SQL…). Es una ayuda, no un compilador. Explicar y mejorar sí necesitan la IA.
- JONY no ejecuta tu código. Quita contraseñas antes de pegarlo.
- Los diagramas escritos por pasos no necesitan IA: un paso por línea, y las decisiones así: `¿Hay stock? sí: Vender; no: Avisar`. Si una rama nombra un paso que ya existe, vuelve a él.

## Herramientas (Fase 7)
Abre **Herramientas** (botón de arriba) o dilo por voz.

| Quieres… | Di o escribe… |
|---|---|
| Un pomodoro | «Inicia un pomodoro», «Pomodoro de 40 minutos con descanso de 10» |
| Controlarlo | «Cuánto falta», «Pausa el pomodoro», «Salta el descanso», «Termina el pomodoro» |
| Hacer cuentas | «Cuánto es 15 por ciento de 80», «Raíz cuadrada de 144 más 5», «Eso por 2» |
| Convertir | «Convierte 5 millas a kilómetros», «Cuántos gramos son 3 libras», «255 a binario», «FF de hexadecimal a decimal» |
| Presentar | «Modo presentación» (usa tu documento; cada «# título» es una diapositiva), «Presenta mi portafolio» |
| Pasar diapositivas | «Siguiente», «Anterior», «Diapositiva 3», «Termina la presentación» (sin repetir «Oye JONY»). También flechas, clic y gestos |
| Usar gestos | «Activa los gestos», «Apaga la cámara» |
| Respaldar | «Haz un respaldo», «Restaura el último respaldo» y luego «Sí, restaura» |

**Gestos:** desliza la mano a la izquierda (siguiente) o a la derecha (anterior), súbela o bájala para desplazar un panel, y tapa la cámara un segundo para que JONY se calle y cierre el panel.

Cosas que conviene saber:
- **Cámara:** la imagen se reduce a 32 × 24 puntos y se analiza en tu navegador. No se graba ni se envía. JONY detecta el movimiento, no reconoce manos: otra persona moviéndose detrás también puede activar un gesto. Funciona mejor con fondo quieto y buena luz.
- **Respaldos:** se guardan los últimos 20 en `backend/data/respaldos`. Incluyen agenda, recuerdos y estudio; no incluyen la clave de la IA ni los borradores de documentos. Antes de restaurar se guarda una copia automática, así que puedes arrepentirte. Para pasar tus datos a otra computadora, descarga uno y usa «Restaurar desde un archivo».
- El pomodoro avisa solo mientras la página está abierta. Si termina con JONY cerrado, te espera en pausa.
- El conversor no incluye monedas, porque necesitaría un servicio de internet.

## Privacidad de la voz
Mientras el micrófono está encendido, Chrome/Edge envía el audio a su servicio de reconocimiento de voz
para convertirlo en texto (necesita internet). JONY no guarda el audio y solo actúa cuando oye «Oye JONY».
Apaga el micrófono cuando no lo uses.

## Seguridad
Servidor solo local (127.0.0.1), política de contenido estricta (sin scripts ni estilos en línea),
la página solo se lee (GET/HEAD) y las escrituras exigen el mismo origen y JSON, lista de hosts permitidos, límite de peticiones, sin `innerHTML`,
Three.js y pdf.js alojados localmente (sin CDN).

Más detalle de carpetas en `docs/ESTRUCTURA.md`.
