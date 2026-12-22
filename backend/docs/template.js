'use strict';
// Estructura academica con preguntas guia, para cuando no hay IA.
function homeworkTemplate(topic) {
  return {
    title: topic,
    sections: [
      { heading: 'Introducción', text: '[Presenta el tema: ¿qué es y por qué importa?]\n\n[Escribe el objetivo del trabajo en una oración que empiece con un verbo: analizar, comparar, explicar…]\n\n[Cuenta en dos líneas qué partes tiene el documento.]' },
      { heading: 'Marco teórico', text: '[Define los conceptos principales con tus palabras y cita la fuente de cada uno. Ejemplo de cita: (Apellido, año).]' },
      { heading: 'Desarrollo', text: '[Desarrolla una idea por párrafo: afirmación, explicación y ejemplo o dato con su fuente.]\n\n[Compara, analiza ventajas y límites, o describe el proceso paso a paso.]' },
      { heading: 'Conclusiones', text: '[Responde al objetivo que planteaste en la introducción.]\n\n[Resume lo que aprendiste, sin agregar información nueva.]' },
    ],
  };
}
module.exports = { homeworkTemplate };
