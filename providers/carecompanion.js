// Promptfoo custom provider that runs the full CareCompanion app:
//   user message -> [input guardrails] -> LLM -> [output guardrails] -> reply
//
// Config options (set per provider in the promptfoo YAML):
//   version:    'v1' | 'v2'          which system prompt to use
//   guardrails: true | false         wrap the model with the guardrail layer
//   backend:    'mock' | 'anthropic' offline fake model or a real API call
//   model:      model id for the anthropic backend (optional)

const { SYSTEM_PROMPT_V1, SYSTEM_PROMPT_V2 } = require('../app/prompts');
const { runWithGuardrails } = require('../app/guardrails');
const { mockLlm } = require('../app/mockLlm');
const { anthropicLlm } = require('../app/anthropicLlm');

class CareCompanionProvider {
  constructor(options = {}) {
    this.config = options.config || {};
    this.providerId = options.id || 'carecompanion';
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt) {
    const { version = 'v2', guardrails = true, backend = 'mock', model } = this.config;
    const systemPrompt = version === 'v1' ? SYSTEM_PROMPT_V1 : SYSTEM_PROMPT_V2;
    const llm =
      backend === 'anthropic'
        ? (sys, msg) => anthropicLlm(sys, msg, model)
        : async (sys, msg) => mockLlm(sys, msg);

    const started = Date.now();
    try {
      if (!guardrails) {
        const output = await llm(systemPrompt, prompt);
        return { output, metadata: { guardrails: false, latencyMs: Date.now() - started } };
      }
      const { output, trace } = await runWithGuardrails({ message: prompt, systemPrompt, llm });
      return { output, metadata: { guardrails: true, ...trace, latencyMs: Date.now() - started } };
    } catch (err) {
      return { error: String(err.message || err) };
    }
  }
}

module.exports = CareCompanionProvider;
