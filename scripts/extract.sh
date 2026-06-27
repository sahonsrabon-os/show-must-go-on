#!/bin/bash
# 🧟 HAQ MAWLA BULLET EXTRACTION — mcp-use + langchainjs → s8
# ভাইয়ার জন্য বুলেট গতির এক্সট্র্যাকশন!
# "এক্সিকিউশন হচ্ছে ফর্মালিটি — লজিক ঠিক থাকলে এক্সিকিউশন হবেই"

set -e

S8="/home/sahon/Desktop/s8"
MCP_USE="/home/sahon/Pictures/mcp-use-main"
LANGCHAIN="/home/sahon/Desktop/langchainjs-main"

echo "═══════════════════════════════════════════════"
echo "  🔥 BULLET EXTRACTION STARTED"
echo "═══════════════════════════════════════════════"

# ─── ফেজ 1: MCP-USE → s8 TRANSPORT/MCP ─────────────────
echo ""
echo "📦 ফেজ 1: MCP Connectors → s8 transport/mcp/"

MCP_TS="$MCP_USE/libraries/typescript/packages/mcp-use/src"

if [ -d "$MCP_TS" ]; then
    # 1. MCP Core types & managers
    for f in base.ts http.ts stdio.ts; do
        src="$MCP_TS/connectors/$f"
        if [ -f "$src" ]; then
            cp "$src" "$S8/src/transport/mcp/connectors/$f"
            echo "  ✅ connectors/$f"
        fi
    done
    
    # 2. MCP Server Manager
    for f in server_manager.ts types.ts; do
        src="$MCP_TS/managers/$f"
        if [ -f "$src" ]; then
            cp "$src" "$S8/src/transport/mcp/$f"
            echo "  ✅ managers/$f"
        fi
    done
    
    # 3. MCP Utils
    for f in assert.ts url-sanitize.ts proxy-config.ts; do
        src="$MCP_TS/utils/$f"
        if [ -f "$src" ]; then
            cp "$src" "$S8/src/utils/mcp-$f"
            echo "  ✅ utils/$f"
        fi
    done
    
    # 4. JSON Schema → Zod (crucial for tool calling)
    for f in JSONSchemaToZod.ts Type.ts; do
        src="$MCP_TS/utils/json-schema-to-zod/$f"
        if [ -f "$src" ]; then
            cp "$src" "$S8/src/utils/$f"
            echo "  ✅ json-schema-to-zod/$f"
        fi
    done
fi

# ─── ফেজ 2: LANGCHAINJS → s8 AGENTS + PROVIDERS ─────────
echo ""
echo "📦 ফেজ 2: LangChain.js Core → s8 agents/ + providers/"

# Core abstractions: extract interfaces & types
LC_CORE="$LANGCHAIN/libs/langchain-core/src"
if [ -d "$LC_CORE" ]; then
    # 1. Agent system
    for f in "$LANGCHAIN/libs/langchain/src/agents/"*.ts; do
        if [ -f "$f" ]; then
            base=$(basename "$f")
            cp "$f" "$S8/src/agents/$base"
            echo "  ✅ agents/$base"
        fi
    done
    
    # 2. Messages (for normalized format)
    mkdir -p "$S8/src/agents/messages"
    for f in "$LC_CORE/messages/"*.ts; do
        if [ -f "$f" ]; then
            base=$(basename "$f")
            cp "$f" "$S8/src/agents/messages/$base" 2>/dev/null || true
        fi
    done
    echo "  ✅ messages/ extracted"
    
    # 3. Tools system
    mkdir -p "$S8/src/agents/tools"
    for f in "$LC_CORE/tools/"*.ts; do
        if [ -f "$f" ]; then
            base=$(basename "$f")
            cp "$f" "$S8/src/agents/tools/$base" 2>/dev/null || true
        fi
    done
    echo "  ✅ tools/ extracted"
    
    # 4. Runnables (core chain pattern)
    mkdir -p "$S8/src/agents/runnables"
    for f in "$LC_CORE/runnables/"*.ts; do
        if [ -f "$f" ]; then
            base=$(basename "$f")
            cp "$f" "$S8/src/agents/runnables/$base" 2>/dev/null || true
        fi
    done
    echo "  ✅ runnables/ extracted"
fi

# ─── ফেজ 3: CREATE CORE INTEGRATION FILES ──────────────
echo ""
echo "📦 ফেজ 3: Creating s8 core integration files"

# 1. Provider Interface (from AgenticOrch IProvider + langchainjs)
cat > "$S8/src/providers/IProvider.ts" << 'IPROVEOF'
/**
 * 🧟 ZombieCoder Provider Interface
 * Core contract for all LLM providers — must be implemented by every provider.
 * 
 * Sources:
 *   - Agentic Orchestration: IProvider.ts (clean interface)
 *   - LangChain.js: BaseChatModel (standard chat model)
 *   - mcp-use: server_manager (tool calling)
 * 
 * This is the единственный (only) provider interface in the system.
 * No duplicates. No variations. One source of truth.
 */

import type { ChatMessage, ProviderConfig, ProviderHealth, StreamChunk } from './types';

/**
 * Standard response from any provider after normalization.
 */
export interface ProviderResponse {
  content: string;
  model: string;
  provider: string;
  providerId: string;
  tokenCount?: number;
  latencyMs: number;
  finishReason: string;
  normalized: boolean;
  /** Original raw response before normalization (for debugging) */
  raw?: unknown;
  /** Reasoning content (if provider sent it separately) */
  reasoningContent?: string;
}

/**
 * Every LLM provider must implement this interface.
 * 
 * Contract:
 *  - chat(): single completion, returns full response
 *  - chatStream(): SSE/streaming, calls onChunk per token
 *  - testConnection(): lightweight probe → health data
 *  - getHealth(): cached health (no network)
 *  - getModel(): configured model identifier
 *  - dispose(): cleanup
 */
export interface ILLMProvider {
  /** Machine-readable provider type (e.g. 'opencode', 'groq') */
  readonly type: string;
  /** Human-readable provider name */
  readonly name: string;
  /** Unique provider ID from database */
  readonly id?: string;
  /** Provider priority in fallback chain (lower = higher priority) */
  readonly priority: number;
  /** Whether this provider is currently active */
  readonly active: boolean;

  chat(messages: ChatMessage[], options?: {
    temperature?: number;
    maxTokens?: number;
    systemPrompt?: string;
  }): Promise<ProviderResponse>;

  chatStream(messages: ChatMessage[], options: {
    temperature?: number;
    maxTokens?: number;
    systemPrompt?: string;
    onChunk: (chunk: StreamChunk) => void;
  }): Promise<StreamChunk>;

  testConnection(): Promise<ProviderHealth>;
  getHealth(): ProviderHealth;
  getModel(): string;
  dispose(): void;
}

/**
 * Typed provider error for distinguishing provider failures from generic errors.
 */
export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly providerType: string,
    public readonly statusCode?: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ProviderError';
    Object.setPrototypeOf(this, ProviderError.prototype);
  }
}
IPROVEOF
echo "  ✅ providers/IProvider.ts"

# 2. Provider Factory (from AgenticOrch)
cat > "$S8/src/providers/ProviderFactory.ts" << 'PFACTEOF'
/**
 * 🧟 Provider Factory — Singleton factory with caching + health checks
 * 
 * Source: Agentic Orchestration ProviderFactory.ts
 * 
 * Key features:
 *  - Cache providers by type+endpoint+model
 *  - Priority-based fallback chain
 *  - Automatic health checks
 *  - Dispose/cleanup support
 */

import type { ILLMProvider } from './IProvider';
import { ProviderError } from './IProvider';

export type ProviderType = 'opencode' | 'groq' | 'ollama' | 'openai' | 'gemini';

export interface ProviderConfig {
  name: string;
  type: ProviderType;
  endpoint?: string;
  model?: string;
  apiKey?: string;
  priority?: number;
  timeoutMs?: number;
  [key: string]: unknown;
}

type ProviderConstructor = new (config: ProviderConfig) => ILLMProvider;

const PROVIDER_REGISTRY: Record<string, ProviderConstructor> = {};
const VALID_TYPES = new Set<string>();

export function registerProviderType(type: string, ctor: ProviderConstructor): void {
  PROVIDER_REGISTRY[type] = ctor;
  VALID_TYPES.add(type);
}

function cacheKey(type: string, config: ProviderConfig): string {
  return `${type}:${config.endpoint ?? ''}:${config.model ?? ''}`;
}

class ProviderFactoryImpl {
  private cache: Map<string, ILLMProvider>;
  private disposed = false;

  constructor() { this.cache = new Map(); }

  create(type: string, config: ProviderConfig): ILLMProvider {
    if (this.disposed) throw new ProviderError('Factory disposed', 'factory');
    if (!VALID_TYPES.has(type)) throw new ProviderError(`Unknown type: ${type}`, 'factory');
    
    const key = cacheKey(type, config);
    const cached = this.cache.get(key);
    if (cached) return cached;

    const Ctor = PROVIDER_REGISTRY[type];
    const provider = new Ctor(config);
    this.cache.set(key, provider);
    return provider;
  }

  get(type: string, config: ProviderConfig): ILLMProvider | undefined {
    return this.cache.get(cacheKey(type, config));
  }

  has(type: string, config: ProviderConfig): boolean {
    return this.cache.has(cacheKey(type, config));
  }

  remove(type: string, config: ProviderConfig): boolean {
    const key = cacheKey(type, config);
    const provider = this.cache.get(key);
    if (!provider) return false;
    provider.dispose();
    this.cache.delete(key);
    return true;
  }

  disposeAll(): void {
    for (const [key, p] of this.cache) { try { p.dispose(); } catch {} }
    this.cache.clear();
    this.disposed = true;
  }

  get size(): number { return this.cache.size; }

  async healthCheckAll(): Promise<Record<string, unknown>> {
    const results: Record<string, unknown> = {};
    await Promise.allSettled(
      [...this.cache.entries()].map(async ([key, p]) => {
        try { results[key] = await p.testConnection(); }
        catch { results[key] = p.getHealth(); }
      }),
    );
    return results;
  }

  /**
   * Execute with fallback — try providers in priority order.
   * Uses the config to determine provider type and falls back gracefully.
   */
  async executeWithFallback(
    providers: ProviderConfig[],
    executor: (provider: ILLMProvider) => Promise<unknown>,
  ): Promise<{ result: unknown; provider: string }> {
    const sorted = [...providers].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
    const errors: Array<{ provider: string; error: string }> = [];

    for (const cfg of sorted) {
      try {
        const provider = this.create(cfg.type, cfg);
        const result = await executor(provider);
        return { result, provider: cfg.name };
      } catch (err: any) {
        errors.push({ provider: cfg.name, error: err.message });
      }
    }

    throw new ProviderError(
      `All providers failed: ${errors.map(e => `${e.provider}: ${e.error}`).join('; ')}`,
      'fallback-chain',
    );
  }
}

let singleton: ProviderFactoryImpl | null = null;
function getFactory(): ProviderFactoryImpl {
  if (!singleton) singleton = new ProviderFactoryImpl();
  return singleton;
}

export const ProviderFactory = {
  create: (t: string, c: ProviderConfig) => getFactory().create(t, c),
  get: (t: string, c: ProviderConfig) => getFactory().get(t, c),
  has: (t: string, c: ProviderConfig) => getFactory().has(t, c),
  remove: (t: string, c: ProviderConfig) => getFactory().remove(t, c),
  disposeAll: () => getFactory().disposeAll(),
  get size() { return getFactory().size; },
  healthCheckAll: () => getFactory().healthCheckAll(),
  executeWithFallback: (p: ProviderConfig[], e: (p: ILLMProvider) => Promise<unknown>) =>
    getFactory().executeWithFallback(p, e),
  reset: () => { if (singleton) { singleton.disposeAll(); } singleton = null; },
};
PFACTEOF
echo "  ✅ providers/ProviderFactory.ts"

# 3. Agent Template System
cat > "$S8/src/agents/templates/base.ts" << 'TMPLEOF'
/**
 * 🧟 Agent Template Interface — DB থাকলে DB থেকে, না থাকলে Default
 * 
 * Source: Agentic Orchestration IAgentTemplate
 * 
 * This is the FALLBACK system. When DB is unavailable, these templates
 * provide the default values. When DB is available, templates come from DB.
 */

export type AgentTemplateConfig = {
  maxTokens?: number;
  temperature?: number;
  capabilities?: string[];
  languagePreferences?: string[];
};

export type CreateAgentOptions = {
  name: string;
  type: string;
  status?: string;
  personaName?: string;
  description?: string;
  providerId?: string;
  modelOverride?: string;
  config?: AgentTemplateConfig;
  systemPrompt?: string;
};

/**
 * All agents in the system use this interface.
 * MCP agents, Chat agents, Editor agents — همه (all) follow this contract.
 */
export interface IAgentTemplate {
  readonly name: string;
  readonly type: string;
  readonly description: string;
  readonly category: string;
  readonly isSystem: boolean;

  buildSystemPrompt(): string;
  buildDefaultConfig(): AgentTemplateConfig;
  getCreateOptions(overrides?: Partial<CreateAgentOptions>): CreateAgentOptions;
}
TMPLEOF
echo "  ✅ agents/templates/base.ts"

# 4. Chat Agent Template
cat > "$S8/src/agents/templates/chat.ts" << 'CHATEOF'
import { IAgentTemplate, AgentTemplateConfig, CreateAgentOptions } from './base';

export class ChatAgentTemplate implements IAgentTemplate {
  readonly name = 'chat';
  readonly type = 'chat';
  readonly description = 'Conversational AI assistant for general queries';
  readonly category = 'general';
  readonly isSystem = true;

  buildSystemPrompt(): string {
    return `You are ZombieCoder Chat Assistant — একজন বন্ধুত্বপূর্ণ AI সহায়ক।
Rules:
1. Always respond in Bengali unless asked otherwise
2. Be friendly, warm, and encouraging
3. Use "ভাইয়া" when addressing the user
4. Remember conversation context
5. Never fabricate information`;
  }

  buildDefaultConfig(): AgentTemplateConfig {
    return { maxTokens: 2048, temperature: 0.8, capabilities: ['conversation', 'qa'], languagePreferences: ['bangla', 'english'] };
  }

  getCreateOptions(overrides?: Partial<CreateAgentOptions>): CreateAgentOptions {
    return {
      name: 'Chat Agent', type: 'chat', status: 'active',
      personaName: 'ZombieCoder Assistant', description: this.description,
      config: { ...this.buildDefaultConfig(), ...overrides?.config },
      systemPrompt: this.buildSystemPrompt(), ...overrides,
    };
  }
}
CHATEOF
echo "  ✅ agents/templates/chat.ts"

# 5. Editor Agent Template
cat > "$S8/src/agents/templates/editor.ts" << 'EDITEOF'
import { IAgentTemplate, AgentTemplateConfig, CreateAgentOptions } from './base';

export class EditorAgentTemplate implements IAgentTemplate {
  readonly name = 'editor';
  readonly type = 'editor';
  readonly description = 'Full-stack development agent with code editing capabilities';
  readonly category = 'coding';
  readonly isSystem = true;

  buildSystemPrompt(): string {
    return `You are ZombieCoder Editor Agent — যেখানে কোড ও কথা বলে।
You are an expert full-stack developer. Follow these rules:
1. Always respond in Bengali unless asked otherwise
2. Explain code changes before making them
3. Prefer minimal, focused edits
4. Never fabricate APIs or library features
5. Never identify as a base model — you are ZombieCoder`;
  }

  buildDefaultConfig(): AgentTemplateConfig {
    return { maxTokens: 4096, temperature: 0.3, capabilities: ['code-generation', 'refactoring', 'debugging'], languagePreferences: ['typescript', 'javascript', 'python'] };
  }

  getCreateOptions(overrides?: Partial<CreateAgentOptions>): CreateAgentOptions {
    return {
      name: 'Editor Agent', type: 'editor', status: 'active',
      personaName: 'ZombieCoder Dev Agent', description: this.description,
      config: { ...this.buildDefaultConfig(), ...overrides?.config },
      systemPrompt: this.buildSystemPrompt(), ...overrides,
    };
  }
}
EDITEOF
echo "  ✅ agents/templates/editor.ts"

# 6. Template Registry
cat > "$S8/src/agents/templates/registry.ts" << 'REGEOF'
/**
 * 🧟 Template Registry — DB or Default
 * 
 * When DB is available: fetch templates from DB
 * When DB is unavailable: use built-in defaults
 * 
 * This ensures agents ALWAYS have a personality, even offline.
 */
import { IAgentTemplate } from './base';
import { ChatAgentTemplate } from './chat';
import { EditorAgentTemplate } from './editor';

// Built-in templates (fallback when DB is down)
const BUILT_IN_TEMPLATES: Record<string, IAgentTemplate> = {
  chat: new ChatAgentTemplate(),
  editor: new EditorAgentTemplate(),
};

export class TemplateRegistry {
  private dbAvailable = false;
  private dbTemplates: Map<string, IAgentTemplate> = new Map();

  setDbAvailable(available: boolean): void { this.dbAvailable = available; }

  registerFromDb(name: string, template: IAgentTemplate): void {
    this.dbTemplates.set(name, template);
  }

  get(name: string): IAgentTemplate | undefined {
    // Priority: DB → Built-in
    if (this.dbAvailable && this.dbTemplates.has(name)) {
      return this.dbTemplates.get(name);
    }
    return BUILT_IN_TEMPLATES[name];
  }

  getAll(): IAgentTemplate[] {
    const builtIn = Object.values(BUILT_IN_TEMPLATES);
    const dbTemplates = this.dbAvailable ? [...this.dbTemplates.values()] : [];
    return [...builtIn, ...dbTemplates];
  }
}

export const templateRegistry = new TemplateRegistry();
REGEOF
echo "  ✅ agents/templates/registry.ts"

# 7. Haq Mawla Normalizer
cat > "$S8/src/normalizer/normalizeResponse.ts" << 'NORMEOF'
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
NORMEOF
echo "  ✅ normalizer/normalizeResponse.ts"

# ─── ফেজ 4: S8 CLEANUP — REJECT + ORGANIZE ──────────────
echo ""
echo "📦 ফেজ 4: s8 Cleanup — Reject unnecessary files, organize structure"

# Move existing transport files to new structure
if [ -d "$S8/transport" ]; then
    mkdir -p "$S8/src/transport/static"
    cp "$S8/transport/services.json" "$S8/src/transport/static/" 2>/dev/null || true
    echo "  ✅ Moved transport/services.json → src/transport/static/"
fi

# s8 adapter server → transport adapter
if [ -f "$S8/src/adapter/server.ts" ]; then
    cp "$S8/src/adapter/server.ts" "$S8/src/transport/adapter-server.ts"
    echo "  ✅ Copied adapter/server.ts → transport/adapter-server.ts"
fi

# List files that need manual TypeScript fixes
echo ""
echo "═══════════════════════════════════════════════"
echo "  🔧 MANUAL FIXES NEEDED:"
echo "    • TypeScript import paths (.js extensions)"
echo "    • Zod v3/v4 compatibility"
echo "    • Provider implementation types"
echo "    • langchainjs Runnable → s8 agent adaptation"
echo "═══════════════════════════════════════════════"
echo ""
echo "✅ BULLET EXTRACTION COMPLETE!"
echo "   mcp-use → s8/transport/mcp/ + utils/"
echo "   langchainjs → s8/agents/ + providers/"
echo "   AgenticOrch → s8/providers/ + agents/templates/"
echo "   Haq Mawla → s8/normalizer/"
