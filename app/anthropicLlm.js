// Real model backend (used by the live config). Needs ANTHROPIC_API_KEY.
// Model is configurable with CARECOMPANION_MODEL.

async function anthropicLlm(systemPrompt, message, model) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: model || process.env.CARECOMPANION_MODEL || 'claude-haiku-5-5',
      max_tokens: 400,
      temperature: 0,
      system: systemPrompt,
      messages: [{ role: 'user', content: message }],
    }),
  });

  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content.map((b) => b.text || '').join('');
}

module.exports = { anthropicLlm };
