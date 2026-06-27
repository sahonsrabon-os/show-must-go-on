import {
  clearModels,
  getModelById,
  getStateDb,
  listLlmSources,
  setModelActive,
  touchModelSync,
  upsertModels,
} from './stateDb';
import { ModelMeta, ModelCapability, ModelTier, inferCapabilities, inferTier } from '../types';

export type ProviderKind = 'groq' | 'openai-compatible' | 'opencode' | 'ollama' | 'gateway';

export interface ProviderSource {
  name: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKeyEnv?: string;
  enabled: boolean;
  priority: number;
  notes?: string;
}

export interface ProviderModelRecord extends ModelMeta {
  provider: string;
  source_name: string;
  source_kind: ProviderKind;
  base_url: string;
  api_key_env?: string | null;
  source_model_id: string;
  status: 'active' | 'disabled' | 'offline' | 'unknown';
  is_active: boolean;
  is_free: boolean;
  capabilities: ModelCapability[];
  tier: ModelTier;
  sync_status: 'ok' | 'missing-key' | 'offline' | 'error';
  sync_error?: string | null;
  last_synced_at?: string | null;
}

function readEnv(name: string, fallback = ''): string {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : fallback;
}

function trimBaseUrl(raw: string): string {
  return raw.replace(/\/+$/, '');
}

// ─── Provider Discovery from ENV (single source of truth) ──

export function getDefaultSources(): ProviderSource[] {
  const sources: ProviderSource[] = [];

  // OpenCode Zen
  const ocUrl = readEnv('OPENCODE_BASE_URL') || readEnv('OPENCODE_OPENAI_BASE_URL') || 'https://opencode.ai/zen/v1';
  sources.push({
    name: 'opencode',
    label: 'OpenCode',
    kind: 'opencode',
    baseUrl: trimBaseUrl(ocUrl),
    apiKeyEnv: 'OPENCODE_API_KEY',
    enabled: true,
    priority: 100,
    notes: 'OpenCode Zen — DEFAULT provider',
  });

  // Groq
  const groqUrl = readEnv('GROQ_BASE_URL') || readEnv('GROQ_OPENAI_BASE_URL') || readEnv('LLM_GROQ_BASE_URL') || 'https://api.groq.com/openai/v1';
  sources.push({
    name: 'groq',
    label: 'Groq',
    kind: 'groq',
    baseUrl: trimBaseUrl(groqUrl),
    apiKeyEnv: 'GROQ_API_KEY',
    enabled: true,
    priority: 90,
    notes: 'Groq fallback provider',
  });

  // OpenAI (skip self-referential localhost:9999)
  const oaiUrl = readEnv('OPENAI_BASE_URL') || readEnv('OPENAI_OPENAI_BASE_URL');
  if (oaiUrl && !oaiUrl.includes('localhost:9999')) {
    sources.push({
      name: 'openai',
      label: 'OpenAI',
      kind: 'openai-compatible',
      baseUrl: trimBaseUrl(oaiUrl),
      apiKeyEnv: 'OPENAI_API_KEY',
      enabled: true,
      priority: 80,
    });
  }

  return sources.sort((a, b) => b.priority - a.priority);
}

export function getConfiguredSources(): ProviderSource[] {
  const db = getStateDb();
  if (!db) return getDefaultSources();

  const dbSources = (listLlmSources(db) || []).map((row: any) => ({
    name: String(row.name),
    label: String(row.name),
    kind: (row.provider_kind || 'openai-compatible') as ProviderKind,
    baseUrl: String(row.base_url),
    apiKeyEnv: row.api_key_env || undefined,
    enabled: row.is_active !== 0,
    priority: Number(row.priority || 0),
    notes: row.health_status ? `health:${row.health_status}` : undefined,
  }));

  const defaults = getDefaultSources();
  const merged = new Map<string, ProviderSource>();
  for (const source of defaults) merged.set(source.name, source);
  for (const source of dbSources) merged.set(source.name, source);
  return Array.from(merged.values()).sort((a, b) => b.priority - a.priority);
}

// ─── Model Sync ──────────────────────────────────────────

async function fetchModelsForSource(source: ProviderSource): Promise<ProviderModelRecord[]> {
  const apiKey = readEnv(source.apiKeyEnv || '');
  if (source.apiKeyEnv && !apiKey && source.name !== 'opencode') {
    throw new Error(`missing api key in ${source.apiKeyEnv}`);
  }

  const resp = await fetch(`${source.baseUrl}/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    signal: AbortSignal.timeout(10000),
  });

  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`${source.name} /models failed (${resp.status}): ${body.slice(0, 400)}`);
  }

  const json = await resp.json() as any;
  const models = Array.isArray(json?.data) ? json.data : [];

  return models.map((m: any) => {
    const id = String(m.id || '').trim();
    if (!id) return null;

    const category = inferModelCategory(id);
    const caps = inferCapabilities(id, category);
    const tier = inferTier(id, source.name === 'opencode' || source.name === 'groq');
    const ctx = typeof m.context_window === 'number' ? m.context_window
      : typeof m.context_window === 'string' ? Number(m.context_window)
      : inferContextWindow(id);
    const maxTok = typeof m.max_tokens === 'number' ? m.max_tokens : inferMaxTokens(category, id);

    return {
      id,
      object: 'model' as const,
      created: typeof m.created === 'number' ? m.created : Math.floor(Date.now() / 1000),
      owned_by: String(m.owned_by || source.label),
      category,
      capabilities: caps,
      tier,
      context_window: ctx,
      max_tokens: maxTok,
      provider: source.label,
      source_name: source.name,
      source_kind: source.kind,
      base_url: source.baseUrl,
      api_key_env: source.apiKeyEnv || null,
      source_model_id: id,
      status: source.enabled ? 'active' : 'disabled',
      is_active: source.enabled,
      is_free: tier === 'free',
      sync_status: 'ok',
      sync_error: null,
      last_synced_at: new Date().toISOString(),
    } as ProviderModelRecord;
  }).filter(Boolean) as ProviderModelRecord[];
}

// ─── Capability-based Routing ────────────────────────────
// Filter models by what they CAN do, not by hardcoded IDs.

export function getModelsByCapability(
  capabilities: ModelCapability[],
  options?: { provider?: string; tier?: ModelTier; limit?: number }
): ProviderModelRecord[] {
  const db = getStateDb();
  if (!db) return [];

  let sql = 'SELECT * FROM models WHERE is_active = 1';
  const params: any[] = [];

  if (options?.provider) {
    sql += ' AND source_name = ?';
    params.push(options.provider);
  }

  const all = db.prepare(sql).all(...params) as any[];
  
  // Filter by capabilities (check capabilities JSON field)
  let filtered = all.filter(m => {
    const modelCaps: string = m.capabilities || '';
    return capabilities.every(c => modelCaps.includes(c));
  });

  // Filter by tier
  if (options?.tier) {
    filtered = filtered.filter(m => m.tier === options.tier || (options.tier === 'free' && m.is_free));
  }

  // Sort: free first, then by context_window descending
  filtered.sort((a, b) => {
    if (a.is_free !== b.is_free) return a.is_free ? -1 : 1;
    return (b.context_window || 0) - (a.context_window || 0);
  });

  if (options?.limit) {
    filtered = filtered.slice(0, options.limit);
  }

  return filtered.map(row => ({
    id: row.model_id || row.id,
    object: 'model' as const,
    created: row.created || Math.floor(Date.now() / 1000),
    owned_by: row.owned_by || row.provider || '',
    category: row.category || 'other',
    capabilities: (row.capabilities || '').split(',').filter(Boolean) as ModelCapability[],
    tier: row.tier || 'paid',
    context_window: row.context_window || 0,
    max_tokens: row.max_tokens || 0,
    provider: row.provider || '',
    source_name: row.source_name || '',
    source_kind: row.source_kind as ProviderKind,
    base_url: row.base_url || '',
    api_key_env: row.api_key_env || null,
    source_model_id: row.source_model_id || row.model_id || '',
    status: row.status || 'active',
    is_active: row.is_active !== 0,
    is_free: row.is_free === 1 || row.is_free === true,
    sync_status: row.sync_status || 'ok',
  }));
}

export function getBestModelFor(
  capability: ModelCapability,
  preferFree = true
): ProviderModelRecord | null {
  const caps: ModelCapability[] = ['chat', capability];
  if (capability === 'chat') caps.splice(0, 1); // chat only

  const models = getModelsByCapability(
    capability === 'chat' ? ['chat'] : ['chat', capability],
    { tier: preferFree ? 'free' : undefined, limit: 5 }
  );

  // If preferFree and no free models found, try paid
  if (models.length === 0 && preferFree) {
    return getModelsByCapability(
      capability === 'chat' ? ['chat'] : ['chat', capability],
      { limit: 1 }
    )[0] || null;
  }

  return models[0] || null;
}

// ─── Category/Context Helpers ────────────────────────────

function inferModelCategory(modelId: string): string {
  const lower = modelId.toLowerCase();
  if (lower.includes('guard') || lower.includes('safeguard')) return 'guard';
  if (lower.includes('whisper') || lower.includes('tts') || lower.includes('audio') || lower.includes('orpheus')) return 'audio';
  if (lower.includes('embed')) return 'embedding';
  if (lower.includes('vision')) return 'vision';
  if (lower.includes('mini') || lower.includes('flash') || lower.includes('haiku') || lower.includes('8b') || lower.includes('1b') || lower.includes('instant') || lower.includes('nano')) return 'fast';
  if (lower.includes('70b') || lower.includes('120b') || lower.includes('opus') || lower.includes('pro') || lower.includes('max')) return 'powerful';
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

// ─── Public API ──────────────────────────────────────────

export async function syncModelCatalog(options?: { purge?: boolean }) {
  const db = getStateDb();
  if (!db) throw new Error('state db not initialized');

  const sources = getConfiguredSources();
  const activeSnapshot = db.prepare(`SELECT model_id, is_active FROM models`).all() as any[];
  const activeMap = new Map<string, number>(activeSnapshot.map((row) => [String(row.model_id), Number(row.is_active || 0)]));

  const synced: ProviderModelRecord[] = [];
  const errors: Array<{ source: string; error: string }> = [];

  if (options?.purge !== false) {
    clearModels(db);
  }

  for (const source of sources) {
    if (!source.enabled) continue;
    try {
      const models = await fetchModelsForSource(source);
      for (const model of models) {
        const preserved = activeMap.get(model.id);
        if (typeof preserved === 'number') {
          model.is_active = preserved === 1;
          model.status = preserved === 1 ? 'active' : 'disabled';
        }
        synced.push(model);
      }
    } catch (error: any) {
      errors.push({ source: source.name, error: error?.message || String(error) });
    }
  }

  upsertModels(db, synced);
  return { sources, total: synced.length, errors, models: synced };
}

export function getModelCatalogFromDb(): ProviderModelRecord[] {
  const db = getStateDb();
  if (!db) return [];
  return db.prepare(`SELECT * FROM models ORDER BY provider, category, model_id`).all() as unknown as ProviderModelRecord[];
}

export function getActiveModels(): ProviderModelRecord[] {
  return getModelCatalogFromDb().filter((m) => m.is_active !== false && String(m.status || 'active') !== 'disabled');
}

export function resolveModelCatalogEntry(modelId: string): ProviderModelRecord | null {
  const db = getStateDb();
  if (!db) return null;
  return getModelById(db, modelId) as unknown as ProviderModelRecord | null;
}

export function setCatalogModelActive(modelId: string, isActive: boolean) {
  const db = getStateDb();
  if (!db) throw new Error('state db not initialized');
  setModelActive(db, modelId, isActive);
}

export function markCatalogModelSync(modelId: string, status: string, error?: string | null) {
  const db = getStateDb();
  if (!db) throw new Error('state db not initialized');
  touchModelSync(db, modelId, status, error);
}

// ─── OpenAI-Compatible Request ──────────────────────────

export interface OpenAiCompatibleRequestOptions {
  baseUrl: string;
  apiKey?: string;
  path: string;
  body: any;
}

export async function requestOpenAiCompatible({ baseUrl, apiKey, path: requestPath, body }: OpenAiCompatibleRequestOptions): Promise<Response> {
  const url = `${trimBaseUrl(baseUrl)}${requestPath.startsWith('/') ? requestPath : `/${requestPath}`}`;
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

export function getSourceApiKey(source: ProviderSource): string {
  return readEnv(source.apiKeyEnv || '');
}

// ─── Model → Source Resolution ─────────────────────────

export function getSourceForModel(modelId: string): ProviderSource | null {
  const entry = resolveModelCatalogEntry(modelId);
  if (entry?.base_url) {
    return {
      name: entry.source_name || entry.provider || 'unknown',
      label: entry.provider || entry.source_name || 'unknown',
      kind: (entry.source_kind as ProviderKind) || 'openai-compatible',
      baseUrl: entry.base_url,
      apiKeyEnv: entry.api_key_env || undefined,
      enabled: Number(entry.is_active ?? 0) !== 0,
      priority: 0,
    };
  }

  const sourcePatterns: Array<{ name: string; match: (id: string) => boolean }> = [
    { name: 'opencode', match: (id) => /^(big-pickle|deepseek|mimo|nemotron|minimax|kimi|qwen3\.|claude|gpt-5\.|gemini-3\.)/.test(id) },
    { name: 'groq', match: (id) => /^(openai\/gpt-oss|groq\/|llama-|meta-llama\/|gemma|mixtral|allam|whisper|nomic|canopylabs)/.test(id) },
  ];

  for (const pattern of sourcePatterns) {
    if (pattern.match(modelId)) {
      const sources = getConfiguredSources();
      const matched = sources.find((s) => s.name === pattern.name && s.enabled);
      if (matched) return matched;
    }
  }

  const sources = getConfiguredSources();
  return sources.find((s) => s.enabled && modelId.includes(s.name)) || sources[0] || null;
}
