// Ajustes generales de JONY. Cambia aqui tu nombre o los tiempos.
export const CONFIG = Object.freeze({
  assistantName: 'JONY',
  userName: 'Jonathan',
  version: '5.0.0 (Fase 5)',
  bootMinMs: 2600,       // duracion minima de la animacion de arranque
  bootMaxMs: 8000,       // si algo tarda mas, el arranque sigue igual
  moduleTimeoutMs: 5000, // maximo por modulo
  apiTimeoutMs: 4000,    // maximo de espera al servidor
  chatTimeoutMs: 75000,  // maximo de espera a una respuesta de la IA
  aiTaskTimeoutMs: 90000, // maximo para generar preguntas, resumenes, diagramas...
  typeDelayMs: 22,       // velocidad de escritura del saludo
  recognitionLang: 'es-EC', // idioma del reconocimiento de voz
  awakeMs: 9000,         // tiempo que JONY espera tu orden despues de llamarlo
});
