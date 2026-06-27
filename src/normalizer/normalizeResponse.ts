/**
 * 🧟 HAQ MAWLA — Universal Normalizer
 * 
 * সব প্রোভাইডার থেকে রেসপন্স → ইউনিফাইড ফরম্যাট
 * No matter which provider responds — the format is always the same.
 * 
 * Supported formats:
 *   - OpenAI Standard: choices[0].message.content
 *   - DeepSeek: content + reasoning_content
 *   - Mimo/North/Nemotron: reasoning_only (content empty!)
 *   - Anthropic: content as blocks
 *   - Gemini: candidates[0].content.parts
 */

export interface NormalizedResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  provider: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
      reasoning_content?: string;
    };
    finish_reason: string;
  }>;
  usage: Record<string, unknown>;
  normalized: boolean;
  meta: {
    contentWasEmpty: boolean;
    hasReasoning: boolean;
    provider: string;
    latency: number;
    originalFormat: string;
  };
}

export function normalizeResponse(raw: any, modelHint?: string): NormalizedResponse {
  if (!raw) {
    return createEmptyResponse('No response from provider', modelHint);
  }

  const id = raw.id || `chatcmpl-${Date.now()}`;
  const created = raw.created || Math.floor(Date.now() / 1000);
  const model = raw.model || modelHint || 'unknown';
  const choice = raw.choices?.[0];

  if (!choice) {
    return normalizeAlternativeFormat(raw, id, created, model, modelHint);
  }

  // ─── Standard OpenAI Format ─────────────────────────────
  const message = choice.message || {};
  let content = message.content || '';
  const reasoning = message.reasoning_content || message.reasoning || null;
  const role = message.role || 'assistant';
  const finish = choice.finish_reason || 'stop';

  // KEY FIX: Mimo, North Mini, Nemotron → content empty, reasoning exists
  let contentWasEmpty = false;
  if (!content && reasoning) {
    content = extractAnswerFromReasoning(
      typeof reasoning === 'string' ? reasoning : JSON.stringify(reasoning)
    );
    contentWasEmpty = true;
  }

  if (content === null || content === undefined) content = '';
  content = String(content);

  const provider = detectProvider(raw, model);

  return {
    id, object: 'chat.completion', created, model, provider,
    choices: [{
      index: 0,
      message: { role, content, ...(reasoning ? { reasoning_content: reasoning } : {}) },
      finish_reason: finish,
    }],
    usage: raw.usage || {},
    normalized: true,
    meta: { contentWasEmpty, hasReasoning: !!reasoning, provider, latency: raw._latency || 0, originalFormat: 'openai-standard' },
  };
}

function normalizeAlternativeFormat(
  raw: any, id: string, created: number, model: string, modelHint?: string
): NormalizedResponse {
  let content = '';
  let role = 'assistant';
  let finish = 'stop';
  let originalFormat = 'alternative';

  // Anthropic format
  if (raw.content) {
    if (Array.isArray(raw.content)) {
      content = raw.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
    } else {
      content = raw.content;
    }
    role = raw.role || 'assistant';
    originalFormat = 'anthropic';
  }
  // Gemini format
  else if (raw.candidates?.[0]) {
    const c = raw.candidates[0];
    if (c.content?.parts) {
      content = c.content.parts.map((p: any) => p.text || '').join('');
    }
    role = c.content?.role || 'assistant';
    finish = (c.finishReason && c.finishReason.toLowerCase()) || 'stop';
    originalFormat = 'gemini';
  }
  // Raw string
  else if (typeof raw === 'string') {
    content = raw;
    originalFormat = 'raw-string';
  }

  return {
    id, object: 'chat.completion', created, model, provider: detectProvider(raw, model),
    choices: [{ index: 0, message: { role, content }, finish_reason: finish }],
    usage: raw.usage || {}, normalized: true,
    meta: { contentWasEmpty: !content, hasReasoning: false, provider: detectProvider(raw, model), latency: raw._latency || 0, originalFormat },
  };
}

export function extractAnswerFromReasoning(text: string): string {
  if (!text) return '';
  let clean = text
    .replace(/^(I need to|The user asks|We are asked|I will|Let me|The user wants|Okay,|Alright,|We need to).*/i, '')
    .replace(/^(So|Thus|Therefore|Hence|Finally),?\s*/i, '')
    .trim();
  if (!clean) clean = text.substring(0, 200);
  return clean;
}

export function detectProvider(raw: any, modelHint?: string): string {
  if (raw.x_groq) return 'Groq';
  if (raw.provider === 'Xiaomi') return 'OpenCode (Xiaomi)';
  if (raw.provider === 'Cohere') return 'OpenCode (Cohere)';
  if (raw.provider === 'Nvidia') return 'OpenCode (Nvidia)';
  if (modelHint?.includes('llama')) return 'Groq';
  if (modelHint?.includes('deepseek') || modelHint?.includes('mimo') || 
      modelHint?.includes('north') || modelHint?.includes('nemotron')) return 'OpenCode';
  return 'Unknown';
}

function createEmptyResponse(error: string, modelHint?: string): NormalizedResponse {
  return {
    id: `chatcmpl-${Date.now()}`, object: 'chat.completion',
    created: Math.floor(Date.now() / 1000), model: modelHint || 'unknown',
    provider: 'error',
    choices: [{ index: 0, message: { role: 'assistant', content: `[Error: ${error}]` }, finish_reason: 'error' }],
    usage: {}, normalized: true,
    meta: { contentWasEmpty: false, hasReasoning: false, provider: 'error', latency: 0, originalFormat: 'error' },
  };
}
