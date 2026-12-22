# JONY — tu asistente estilo JARVIS

Asistente web personal que corre en tu computadora y se maneja con la voz: «**Oye JONY**, ¿qué tengo hoy?».
Agenda, estudio, documentos, código, herramientas, presentaciones y gestos con la cámara, con un núcleo 3D animado.

- [Cómo abrirlo](#cómo-abrirlo-en-windows) · [Hablarle](#hablarle) · [Conectar la IA](#conectar-la-ia) · [Qué conviene saber](#qué-conviene-saber) · [Todos los comandos](#todos-los-comandos-de-voz) · [Privacidad y seguridad](#privacidad-y-seguridad) · [Si algo falla](#si-algo-falla)

## Cómo abrirlo en Windows
1. Instala **Node.js LTS** desde https://nodejs.org (una sola vez).
2. Descomprime esta carpeta.
3. Doble clic en **`INICIAR.bat`**. Se abre el navegador en `http://localhost:3000`.

También sirve: abrir una terminal en la carpeta y ejecutar `npm install` y luego `npm start`.
**No abras `index.html` con doble clic**: el navegador bloquea los módulos y JONY no arranca.
Usa **Chrome o Edge**: son los que tienen reconocimiento de voz.

**Si ya usabas una versión anterior:** copia tu carpeta `backend/data` y tu archivo `.env` a la carpeta nueva. Ahí están tus datos y tu clave.

## Hablarle
Pulsa el micrófono y di *«Oye JONY»* más tu orden, o solo *«Oye JONY»*, espera el *«Dime»* y habla. Todo lo que se dice también se puede escribir.
Mientras dictas, respondes un quiz o presentas, no hace falta repetir «Oye JONY».
Di *«Oye JONY, ayuda»* para ver los comandos en pantalla.

Tres cosas las pide el propio navegador y necesitan un clic tuyo: permitir el micrófono, permitir la cámara y elegir un archivo.

## Conectar la IA
JONY funciona sin IA. Para que converse, cree preguntas nuevas, corrija textos y revise código con Claude:
1. Consigue una clave en https://console.anthropic.com (Settings > API Keys). Es un servicio de pago aparte.
2. Abre el archivo `.env` (INICIAR.bat lo crea la primera vez) y pega la clave en `ANTHROPIC_API_KEY=`.
3. Reinicia JONY. El diagnóstico mostrará «IA (Claude)» en verde.

Opcionales en `.env`: `ANTHROPIC_MODEL`, `AI_MAX_TOKENS`, `USER_NAME`, `PORT`. Di «desactiva la IA» para que nada salga de tu computadora.

| | Sin IA | Con IA |
|---|---|---|
| Quiz y tarjetas | Banco local: 75 preguntas y 50 tarjetas | Preguntas nuevas de cualquier tema |
| Resumir | Las frases más importantes, textuales | Resumen redactado |
| Tarea ULEAM | Estructura con preguntas guía | Borrador completo para que lo revises |
| Código | Revisión rápida de descuidos | Explicar, buscar errores y mejorar |
| Diagramas | Escribiendo los pasos | Describiendo el proceso |
| Conversar, corregir textos | No | Sí |

La IA puede equivocarse. Revisa lo que escribe antes de entregarlo o estudiarlo.

## Qué conviene saber
**Agenda.** Las alarmas y el pomodoro solo suenan con la página abierta. Si dices una hora sin aclarar, de 1 a 6 se entiende de la tarde y de 7 a 11 de la mañana. La primera vez que entras cada día, JONY te cuenta tu resumen.

**Estudio.** Materias: Redes, Desarrollo de software, UI/UX, Estadística y probabilidad, Ética profesional, y las que agregues (esas necesitan la IA para crear preguntas). Puedes editar el banco en `backend/study/bank/`. El cronómetro sigue contando aunque cierres JONY y guarda como máximo 6 horas.

**Documentos.** Se leen PDF con texto, Word `.docx`, `.txt` y `.md` de hasta 25 MB; no los PDF escaneados ni el `.doc` antiguo. El borrador se guarda solo en ese navegador: descárgalo. El PDF no admite emojis; Word sí.
Al dictar puedes decir: «título Introducción», «subtítulo», «viñeta», «coma», «punto y aparte», «dos puntos», «abre paréntesis», «borra eso», «lee lo que llevo».

**Formato ULEAM.** Sigue la guía PAT-04-F-019: A4, márgenes de 2,54 cm, Times New Roman 12, interlineado 1,5, texto justificado, numeración romana y luego arábiga, y referencias con sangría francesa. La guía no fija la portada; la de JONY es una propuesta. La IA marca con `[agregar fuente]` lo que debes respaldar.

**Diagramas por pasos.** Un paso por línea, y las decisiones así: `¿Hay stock? sí: Vender; no: Avisar`. Si una rama nombra un paso que ya existe, vuelve a él.

**Presentaciones.** Cada «# título» de tu documento es una diapositiva. Se pasan con la voz, las flechas, clic o gestos.

**Gestos.** Mano a la izquierda: siguiente. A la derecha: anterior. Arriba o abajo: desplaza el panel. Tapar la cámara un segundo: JONY se calla y cierra el panel. Detecta movimiento, no reconoce manos: usa un fondo quieto y buena luz.

**Respaldos.** Se guardan los últimos 20 en `backend/data/respaldos`, sin la clave de la IA ni los borradores de documentos. Antes de restaurar se guarda una copia automática. Descarga uno de vez en cuando a otro disco.

**Portafolio.** Edita `backend/data/portfolio.json` y recarga la página.

## Todos los comandos de voz
Son ejemplos: JONY entiende también sinónimos. Lo que no es una orden se le pregunta a la IA, si está conectada.

<!-- comandos: esta lista se genera con «npm run comandos» -->
### Agenda
| Para… | Di o escribe… |
|---|---|
| Abrir mi agenda, tareas, hábitos o calendario | «Abre mi agenda», «Mis tareas», «Muéstrame el calendario» |
| Agregar una tarea | «Agrégame una tarea: entregar el informe mañana», «Nueva tarea: estudiar redes el viernes» |
| Apagar la alarma que suena | «Listo», «Apaga la alarma» |
| Borrar las tareas hechas | «Borra las tareas hechas» |
| Borrar un hábito | «Elimina el hábito de leer» |
| Borrar una tarea | «Borra la tarea de comprar pan» |
| Buscar en mis cosas | «Busca redes en mis tareas», «Busca en mis notas el examen» |
| Cancelar un recordatorio | «Cancela el recordatorio de llamar a mamá» |
| Cómo van mis hábitos y rachas | «Cómo van mis hábitos», «Mi racha» |
| Crear un hábito | «Crea un hábito de leer», «Nuevo hábito: hacer ejercicio 4 veces por semana» |
| Crear un recordatorio | «Recuérdame llamar a mamá mañana a las 5 de la tarde», «Avísame en 10 minutos que saque el pan» |
| Marcar una tarea o hábito como hecho | «Ya hice ejercicio», «Ya terminé el informe de redes», «Marca como hecha la tarea de comprar pan» |
| Posponer la alarma que suena | «Pospón 10 minutos», «Más tarde» |
| Preguntar por mis recordatorios | «Qué recordatorios tengo» |
| Preguntar por mis tareas | «Qué tareas tengo para hoy», «Tareas pendientes» |
| Resumen del día | «Qué tengo hoy», «Qué tengo mañana», «Resumen del día» |

### Código
| Para… | Di o escribe… |
|---|---|
| Descargar el diagrama | «Descarga el diagrama» |
| Explicar, revisar o mejorar tu código | «Explica mi código», «Busca errores en mi código», «Mejora mi código» |
| Hacer un diagrama de flujo | «Haz un diagrama de: pedir datos, validar, luego guardar», «Dibuja un diagrama de flujo para sacar dinero de un cajero» |
| Modo programador | «Modo programador», «Abre los diagramas» |

### Concentración
| Para… | Di o escribe… |
|---|---|
| Activar el modo concentración | «Modo concentración», «Activa el modo concentración» |
| Salir del modo concentración | «Desactiva el modo concentración», «Sal del modo concentración» |

### Conversación
| Para… | Di o escribe… |
|---|---|
| Agradecer | «Gracias» |
| Presentarse | «Quién eres», «Cómo te llamas» |
| Saludar | «Hola», «Buenas tardes» |

### Documentos
| Para… | Di o escribe… |
|---|---|
| Abrir los documentos | «Abre los documentos», «Abre mi borrador» |
| Ayuda con una tarea de la universidad | «Ayúdame con un trabajo de la universidad sobre redes», «Prepara un informe sobre energía solar» |
| Corregir el documento con IA | «Corrige el documento», «Haz el texto más formal» |
| Descargar el documento en Word o PDF | «Descárgalo en Word», «Guarda el documento en PDF» |
| Dictar un documento | «Quiero dictar un documento», «Empieza el dictado» |
| Leer el documento en voz alta | «Léeme el documento» |
| Resumir un PDF o Word | «Resume el documento», «Quiero subir un PDF» |
| Terminar el dictado | «Termina el dictado» |

### Estudio
| Para… | Di o escribe… |
|---|---|
| Abrir el panel de estudio | «Abre el estudio», «Modo estudio» |
| Abrir la calculadora de estadística | «Abre estadística», «Teorema de Bayes» |
| Empezar a medir tu tiempo de estudio | «Voy a estudiar redes», «Modo estudio de ética» |
| Pausar o reanudar el tiempo de estudio | «Pausa el cronómetro», «Reanuda el estudio» |
| Practicar con un quiz o tarjetas | «Hazme un quiz de redes», «Quiz de 10 preguntas de ética», «Tarjetas de UX sobre accesibilidad» |
| Preguntar cuánto has estudiado | «Cuánto he estudiado hoy», «Cuánto estudié redes esta semana» |
| Resolver estadística y probabilidad paso a paso | «Combinaciones de 10 en 3», «Media de 4, 8, 6 y 5», «Bayes 1%, 99%, 5%» |
| Responder durante un quiz o con tarjetas | «La B», «No sé», «Repite la pregunta», «Voltea», «La sabía», «Termina el quiz» |
| Resumir un tema o un texto | «Hazme un resumen del modelo OSI», «Resúmeme la ley de Fitts» |
| Terminar y guardar el tiempo de estudio | «Terminé de estudiar», «Detén el cronómetro» |

### Gestos
| Para… | Di o escribe… |
|---|---|
| Activar los gestos con la mano | «Activa los gestos», «Enciende la cámara» |
| Apagar la cámara | «Apaga la cámara», «Desactiva los gestos» |

### Herramientas
| Para… | Di o escribe… |
|---|---|
| Abrir las herramientas | «Abre las herramientas», «Abre la calculadora» |
| Cancelar la restauración | «No, cancela» |
| Confirmar la restauración | «Sí, restaura» |
| Convertir unidades y bases | «Convierte 5 millas a kilómetros», «Cuántos gramos son 3 libras», «255 a binario», «FF de hexadecimal a decimal» |
| Hacer cuentas | «Cuánto es 15 por ciento de 80», «Raíz cuadrada de 144 más 5», «25 por 4 menos 10» |
| Hacer un respaldo de tus datos | «Haz un respaldo», «Respalda mis datos» |
| Iniciar un pomodoro | «Inicia un pomodoro», «Pomodoro de 40 minutos» |
| Pausar el pomodoro | «Pausa el pomodoro» |
| Preguntar cuánto falta del pomodoro | «Cuánto falta» |
| Reanudar el pomodoro | «Reanuda el pomodoro» |
| Restaurar un respaldo | «Restaura el último respaldo» |
| Saltar a la siguiente fase | «Salta el descanso» |
| Terminar el pomodoro | «Termina el pomodoro» |

### IA
| Para… | Di o escribe… |
|---|---|
| Activar la IA | «Activa la IA», «Usa la inteligencia artificial» |
| Desactivar la IA (modo local) | «Desactiva la IA», «Modo local» |
| Saber si la IA está conectada | «Estás conectado», «Qué modelo usas» |

### Información
| Para… | Di o escribe… |
|---|---|
| Decir la fecha | «Qué día es hoy», «Qué fecha es» |
| Decir la hora | «Qué hora es» |

### Memoria
| Para… | Di o escribe… |
|---|---|
| Cancelar | «No» |
| Confirmar | «Sí» |
| Olvidar la conversación | «Olvida la conversación», «Empecemos de nuevo» |
| Olvidar todo (pide confirmación) | «Olvida todo», «Borra tu memoria» |
| Olvidar un recuerdo | «Olvida lo de estadística», «Olvida que entrego el viernes» |
| Recordar algo | «Recuerda que mi materia favorita es estadística», «Memoriza que entrego el informe el viernes» |
| Ver lo que recuerdo | «Qué recuerdas de mí», «Muéstrame tu memoria» |

### Navegación
| Para… | Di o escribe… |
|---|---|
| Abrir el diagnóstico | «Estado del sistema», «Abre el diagnóstico» |
| Abrir el portafolio | «Ver portafolio», «Muéstrame mis proyectos», «Abre mi currículum» |
| Cerrar el panel abierto | «Cerrar», «Volver al inicio» |
| Ver la lista de comandos | «Ayuda», «Qué puedes hacer», «Lista de comandos» |

### Personalidad
| Para… | Di o escribe… |
|---|---|
| Cambiar de personalidad | «Modo Stark», «Personalidad formal», «Háblame como amigo» |
| Saber qué personalidad tengo | «Qué personalidad tienes» |

### Presentación
| Para… | Di o escribe… |
|---|---|
| Pasar diapositivas | «Siguiente», «Anterior», «Diapositiva 3» |
| Presentar tu documento | «Modo presentación», «Presenta mi documento» |
| Presentar tu portafolio | «Presenta mi portafolio» |
| Terminar la presentación | «Termina la presentación» |

### Sistema
| Para… | Di o escribe… |
|---|---|
| Activar voz y sonidos | «Activar voz», «Activa el sonido» |
| Repetir lo último que dije | «Repite eso», «Dilo otra vez» |
| Silenciar a JONY | «Silencio», «Cállate», «Sin sonido» |

### Voz
| Para… | Di o escribe… |
|---|---|
| Apagar el micrófono | «Deja de escuchar», «Apaga el micrófono» |
| Encender el micrófono | «Escúchame», «Activa el micrófono» |
<!-- fin de los comandos -->

## Privacidad y seguridad
- **Tus datos** (agenda, memoria, estudio, respaldos) viven en `backend/data`, solo en tu computadora. No los subas a internet ni a GitHub.
- **Voz:** con el micrófono encendido, Chrome o Edge envían el audio a su servicio de reconocimiento para convertirlo en texto. JONY no guarda el audio y solo actúa cuando oye «Oye JONY».
- **Cámara:** la imagen se reduce a 32 × 24 puntos y se analiza en tu navegador. No se graba ni se envía.
- **IA:** con la IA activa se envía a Claude lo que le preguntas, los recuerdos que le pediste guardar y el texto o código que mandes a resumir, corregir o revisar.
- **La clave** está solo en `.env`, en el servidor. Nunca llega al navegador, a los respaldos ni al zip.
- El servidor solo atiende a tu propia computadora (127.0.0.1), con política de contenido estricta, límite de peticiones y validación de todo lo que recibe. Las librerías (Three.js, pdf.js) están incluidas; no se carga nada de internet.

## Si algo falla
Di «Estado del sistema» o abre **Diagnóstico**: dice qué pieza falló y en qué archivo.

| Problema | Solución |
|---|---|
| El puerto está ocupado | En `.env` pon `PORT=3100` y entra a `http://localhost:3100` |
| No me escucha | Usa Chrome o Edge, permite el micrófono en el candado de la barra de direcciones y revisa tu internet |
| No habla | Pulsa «Sonido», o haz un clic en la página: el navegador no deja sonar antes del primer clic |
| La IA no responde | El mensaje dice la causa: clave, saldo o conexión |

Para quien programa: `docs/ESTRUCTURA.md` explica cada archivo y `npm test` corre todas las pruebas.
