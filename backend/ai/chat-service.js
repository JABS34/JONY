'use strict';
// Orquesta una respuesta: memoria + personalidad + historial reciente -> IA -> guarda la conversacion.
const { streamChat } = require('./anthropic');
const { buildSystemPrompt } = require('./prompt');
const { AiError } = require('./errors');

const HISTORY_MESSAGES = 12;

function createChatService({ ai, store, userName }) {
  return {
    isConfigured: () => Boolean(ai.apiKey),

    async run({ message, signal, onText }) {
      if (!ai.apiKey) throw new AiError('no_key');
      const state = await store.read();
      if (!state.settings.ai) throw new AiError('disabled');

      const system = buildSystemPrompt({
        userName,
        personality: state.settings.personality,
        facts: state.facts,
        now: new Date(),
      });
      const history = state.conversation.slice(-HISTORY_MESSAGES).map((m) => ({ role: m.role, content: m.content }));
      while (history.length && history[0].role !== 'user') history.shift();
      const messages = [...history, { role: 'user', content: message }];

      const result = await streamChat({
        apiKey: ai.apiKey,
        baseUrl: ai.baseUrl,
        model: ai.model,
        system,
        messages,
        maxTokens: ai.maxTokens,
        timeoutMs: ai.timeoutMs,
        signal,
        onText,
      });
      // Solo se guarda la conversacion si la respuesta llego completa.
      await store.appendConversation(message, result.text);
      return result;
    },
  };
}

module.exports = { createChatService, HISTORY_MESSAGES };
