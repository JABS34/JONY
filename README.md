# JONY — asistente estilo JARVIS (Fases 1 a 5)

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

## Privacidad de la voz
Mientras el micrófono está encendido, Chrome/Edge envía el audio a su servicio de reconocimiento de voz
para convertirlo en texto (necesita internet). JONY no guarda el audio y solo actúa cuando oye «Oye JONY».
Apaga el micrófono cuando no lo uses.

## Seguridad
Servidor solo local (127.0.0.1), política de contenido estricta (sin scripts ni estilos en línea),
la página solo se lee (GET/HEAD) y las escrituras exigen el mismo origen y JSON, lista de hosts permitidos, límite de peticiones, sin `innerHTML`,
Three.js alojado localmente (sin CDN).

Más detalle de carpetas en `docs/ESTRUCTURA.md`.
