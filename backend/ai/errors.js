'use strict';
// Errores de la IA con un mensaje seguro para mostrar al usuario (nunca incluye la clave ni datos internos).
const MESSAGES = {
  no_key: 'Todavía no tengo conectada la IA. Agrega tu clave en el archivo .env y reinicia JONY (la guía está en el README).',
  disabled: 'La IA está desactivada. Di «activa la IA» para volver a usarla.',
  auth: 'La clave de la IA no es válida o no tiene permiso. Revisa ANTHROPIC_API_KEY en el archivo .env.',
  billing: 'Tu cuenta de Anthropic no tiene saldo disponible para usar la API.',
  model: 'El modelo configurado no existe. Revisa ANTHROPIC_MODEL en el archivo .env.',
  rate: 'La IA está recibiendo demasiadas peticiones. Espera un momento y vuelve a intentarlo.',
  overloaded: 'El servicio de IA está saturado ahora mismo. Intenta de nuevo en unos segundos.',
  network: 'No pude conectarme a la IA. Revisa tu conexión a internet.',
  timeout: 'La IA tardó demasiado en responder. Intenta de nuevo.',
  empty: 'La IA no devolvió ninguna respuesta. Intenta reformular la pregunta.',
  format: 'La IA respondió con un formato que no pude usar. Intenta de nuevo.',
  bad_request: 'La IA rechazó la petición.',
  busy: 'Ya hay demasiadas conversaciones en curso. Espera un momento.',
  aborted: 'Petición cancelada.',
  server: 'Algo salió mal al hablar con la IA.',
};

class AiError extends Error {
  constructor(code, status) {
    super(code);
    this.name = 'AiError';
    this.code = MESSAGES[code] ? code : 'server';
    this.status = status || null;
    this.publicMessage = MESSAGES[this.code];
  }
}

module.exports = { AiError, MESSAGES };
