// ─── Provider Bootstrap Script ────────────────────────────
// Runs on startup: discovers providers from environment variables,
// syncs their models from the /models endpoint, stores everything
// in the database, and registers provider factories.
//
// No hardcoded model lists — everything comes from:
//   1. Environment variables (provider URLs + API keys)
//   2. Provider API (/v1/models endpoint) at runtime
//   3. Database (cached state from last sync)
// ──────────────────────────────────────────────────────────

import { getStateDb, upsertProvider, upsertProviderModel, upsertProviderTool } from '../services/stateDb';
import { getProviderRegistry } from './provider-registry';
import { OpenCodeProvider } from './implementations/opencode.provider';
import { GroqProvider } from './implementations/groq.provider';
import { OpenAiProvider } from './implementations/openai.provider';
import { ProviderConfig } from './types';
import { ModelCapability, ModelTier, inferCapabilities, inferTier } from '../types';

// ─── Provider Discovery from ENV ─────────────────────────
// Reads environment variables to find configured providers.
// Convention: <NAME>_BASE_URL + <NAME>_API_KEY

interface DiscoveredProvider {
  id: string;
  name: string;
  type: string;
  baseUrl: string;
  apiKeyEnv: string;
  priority: number;
  capabilities: {
    streaming: boolean;
    toolCalling: boolean;
    vision: boolean;
    audio: boolean;
    embeddings: boolean;
    systemMessages: boolean;
  };
}

function readEnv(name: string): string {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : '';
}

function discoverProviders(): DiscoveredProvider[] {
  const providers: DiscoveredProvider[] = [];

  // ─── OpenCode Zen ─────────────────────────────────────
  const ocUrl = readEnv('OPENCODE_BASE_URL') || readEnv('OPENCODE_OPENAI_BASE_URL') || 'https://opencode.ai/zen/v1';
  if (ocUrl) {
    providers.push({
      id: 'opencode',
      name: 'OpenCode Zen',
      type: 'opencode',
      baseUrl: ocUrl.replace(/\/+$/, ''),
      apiKeyEnv: 'OPENCODE_API_KEY',
      priority: 100,
      capabilities: { streaming: true, toolCalling: true, vision: true, audio: false, embeddings: false, systemMessages: true },
    });
  }

  // ─── Groq ─────────────────────────────────────────────
  const groqUrl = readEnv('GROQ_BASE_URL') || readEnv('GROQ_OPENAI_BASE_URL') || readEnv('LLM_GROQ_BASE_URL') || 'https://api.groq.com/openai/v1';
  const groqKey = readEnv('GROQ_API_KEY') || readEnv('LLM_GROQ_API_KEY') || readEnv('LLM_FALLBACK_API_KEY');
  if (groqUrl) {
    providers.push({
      id: 'groq',
      name: 'Groq',
      type: 'groq',
      baseUrl: groqUrl.replace(/\/+$/, ''),
      apiKeyEnv: groqKey ? 'GROQ_API_KEY' : '',
      priority: 90,
      capabilities: { streaming: true, toolCalling: true, vision: true, audio: true, embeddings: true, systemMessages: true },
    });
  }

  // ─── OpenAI ───────────────────────────────────────────
  const oaiUrl = readEnv('OPENAI_BASE_URL') || readEnv('OPENAI_OPENAI_BASE_URL');
  const oaiKey = readEnv('OPENAI_API_KEY');
  if (oaiUrl && oaiUrl !== 'http://localhost:9999/v1') { // skip self-referential
    providers.push({
      id: 'openai',
      name: 'OpenAI',
      type: 'openai',
      baseUrl: oaiUrl.replace(/\/+$/, ''),
      apiKeyEnv: 'OPENAI_API_KEY',
      priority: 80,
      capabilities: { streaming: true, toolCalling: true, vision: true, audio: true, embeddings: true, systemMessages: true },
    });
  }

  // ─── Generic OpenAI-compatible (FROM LLM_LOCAL / custom) ─
  const localUrl = readEnv('LLM_LOCAL_BASE_URL');
  const localKey = readEnv('LLM_LOCAL_API_KEY');
  if (localUrl && !providers.some(p => p.baseUrl === localUrl)) {
    providers.push({
      id: 'local',
      name: 'Local LLM',
      type: 'openai',
      baseUrl: localUrl.replace(/\/+$/, ''),
      apiKeyEnv: 'LLM_LOCAL_API_KEY',
      priority: 50,
      capabilities: { streaming: true, toolCalling: true, vision: false, audio: false, embeddings: false, systemMessages: true },
    });
  }

  return providers.sort((a, b) => b.priority - a.priority);
}

// ─── Fetch Models from Provider API ──────────────────────

interface FetchedModel {
  id: string;
  category: string;
  context_window: number;
  max_output_tokens: number;
  is_free: boolean;
  capabilities: ModelCapability[];
  tier: ModelTier;
  supports_tools: boolean;
  supports_vision: boolean;
}

async function fetchModels(def: DiscoveredProvider): Promise<FetchedModel[]> {
  const apiKey = readEnv(def.apiKeyEnv);
  const url = `${def.baseUrl}/models`;

  const resp = await fetch(url, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    signal: AbortSignal.timeout(10000),
  });

  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

  const json = await resp.json() as any;
  const data = Array.isArray(json?.data) ? json.data : [];

  return data.map((m: any) => {
    const id = String(m.id || '').trim();
    if (!id) return null;

    const category = inferModelCategory(id);
    const caps = inferCapabilities(id, category);
    const tier = inferTier(id, def.id === 'opencode' || def.id === 'groq');

    return {
      id,
      category,
      context_window: m.context_window ?? inferContextWindow(id),
      max_output_tokens: m.max_tokens ?? inferMaxTokens(category, id),
      is_free: tier === 'free',
      capabilities: caps,
      tier,
      supports_tools: !id.includes('embed') && !id.includes('whisper') && !id.includes('guard') && !id.includes('tts'),
      supports_vision: caps.includes('vision'),
    };
  }).filter(Boolean) as FetchedModel[];
}

// ─── Helpers ─────────────────────────────────────────────

function inferModelCategory(modelId: string): string {
  const lower = modelId.toLowerCase();
  if (lower.includes('guard') || lower.includes('safeguard')) return 'guard';
  if (lower.includes('whisper') || lower.includes('tts') || lower.includes('audio') || lower.includes('orpheus')) return 'audio';
  if (lower.includes('embed')) return 'embedding';
  if (lower.includes('vision')) return 'vision';
  if (lower.includes('mini') || lower.includes('flash') || lower.includes('haiku') || lower.includes('8b') || lower.includes('1b') || lower.includes('instant') || lower.includes('nano')) return 'fast';
  if (lower.includes('70b') || lower.includes('120b') || lower.includes('opus') || lower.includes('pro') || lower.includes('max') || lower.includes('powerful')) return 'powerful';
  return 'balanced';
}

function inferContextWindow(modelId: string): number {
  const lower = modelId.toLowerCase();
  if (lower.includes('gemini')) return 1048576;
  if (lower.includes('claude')) return 200000;
  if (lower.includes('gpt-5') || lower.includes('o1') || lower.includes('o3')) return 200000;
  return 131072;
}

function inferMaxTokens(category: string, modelId: string): number {
  if (category === 'audio' || category === 'embedding') return 0;
  if (category === 'guard') return 512;
  const lower = modelId.toLowerCase();
  if (lower.includes('o1') || lower.includes('o3')) return 100000;
  if (lower.includes('claude') || lower.includes('deepseek') || lower.includes('gpt-5') || lower.includes('gemini')) return 65536;
  if (category === 'fast') return 8192;
  return 32768;
}

// ─── Provider Factory Registration ──────────────────────

function registerFactories(): void {
  const registry = getProviderRegistry();
  registry.registerFactory('opencode', (config: ProviderConfig) => new OpenCodeProvider(config));
  registry.registerFactory('groq', (config: ProviderConfig) => new GroqProvider(config));
  registry.registerFactory('openai', (config: ProviderConfig) => new OpenAiProvider(config));
  registry.registerFactory('ollama', (config: ProviderConfig) => new OpenAiProvider(config));
  registry.setDefaultFactory((config: ProviderConfig) => new OpenAiProvider(config));
}

// ─── Bootstrap Entry Point ──────────────────────────────

export async function bootstrapProviders(): Promise<{
  discovered: number;
  synced: number;
  toolsRegistered: number;
  errors: string[];
}> {
  const db = getStateDb();
  if (!db) return { discovered: 0, synced: 0, toolsRegistered: 0, errors: ['Database not initialized'] };

  registerFactories();

  const result = { discovered: 0, synced: 0, toolsRegistered: 0, errors: [] as string[] };
  const providers = discoverProviders();

  for (const def of providers) {
    try {
      // Check if API key is actually available
      const hasKey = readEnv(def.apiKeyEnv).length > 0;

      // Upsert provider record
      upsertProvider(db, {
        id: def.id,
        name: def.name,
        type: def.type,
        base_url: def.baseUrl,
        api_key_env: def.apiKeyEnv,
        priority: def.priority,
        is_active: hasKey || def.id === 'opencode', // OpenCode always active (free tier)
        capabilities: def.capabilities,
      });
      result.discovered++;

      // Register tools
      const tools = [
        { name: 'chat', type: 'chat', description: 'Chat completion' },
        { name: 'stream', type: 'streaming', description: 'Streaming chat' },
        { name: 'tools', type: 'tool_call', description: 'Tool/function calling' },
      ];
      if (def.capabilities.vision) tools.push({ name: 'vision', type: 'vision', description: 'Image understanding' });
      if (def.capabilities.audio) tools.push({ name: 'audio', type: 'audio', description: 'Speech processing' });
      if (def.capabilities.embeddings) tools.push({ name: 'embeddings', type: 'embedding', description: 'Text embeddings' });

      for (const t of tools) {
        upsertProviderTool(db, {
          id: `${def.id}:${t.name}`,
          provider_id: def.id,
          tool_name: t.name,
          tool_type: t.type,
          description: t.description,
          is_available: hasKey,
        });
        result.toolsRegistered++;
      }

      // Try to sync models from the API
      try {
        const models = await fetchModels(def);
        for (const m of models) {
          upsertProviderModel(db, {
            id: `${def.id}:${m.id}`,
            provider_id: def.id,
            model_id: m.id,
            context_window: m.context_window,
            max_output_tokens: m.max_output_tokens,
            category: m.category,
            is_free: m.is_free,
            tier: m.tier,
            capabilities: m.capabilities.join(','),
            supports_tools: m.supports_tools,
            supports_vision: m.supports_vision,
            supports_streaming: true,
            is_active: true,
          });
          result.synced++;
        }
        console.log(`  ✓ ${def.id}: synced ${models.length} models from API`);
      } catch (err: any) {
        // API sync failed — mark provider active but with 0 models
        // Models will be populated on next server restart
        console.warn(`  ⚠ ${def.id}: API sync failed (${err.message}), 0 models synced`);
      }
    } catch (err: any) {
      result.errors.push(`${def.id}: ${err.message}`);
    }
  }

  console.log(`✅ Bootstrap: ${result.discovered} providers, ${result.synced} models, ${result.toolsRegistered} tools`);
  if (result.errors.length > 0) {
    console.warn(`⚠️ Bootstrap errors: ${result.errors.join('; ')}`);
  }

  return result;
}
