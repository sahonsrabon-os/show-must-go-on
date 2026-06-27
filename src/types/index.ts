export interface LogEntry {
  timestamp: string;
  method: string;
  path: string;
  model: string;
  status: number;
  duration_ms: number;
  tokens: number;
  success: boolean;
  error?: string;
}

// ─── Model Capability System ──────────────────────────────
// Each model has categories that define what it CAN do.
// A model can belong to MULTIPLE capabilities.
// Routing functions filter by these flags.

export type ModelCapability =
  | 'chat'        // General conversation
  | 'code'        // Code generation & editing
  | 'reasoning'   // Complex reasoning (chain-of-thought)
  | 'fast'        // Low-latency / lightweight
  | 'vision'      // Image understanding
  | 'audio'       // Speech-to-text / text-to-speech
  | 'embedding'   // Text embeddings
  | 'guard'       // Content moderation / safety
  | 'other';

export type ModelTier = 'free' | 'paid';

export interface ModelMeta {
  id: string;
  object: 'model';
  created: number;
  owned_by: string;
  context_window: number;
  max_tokens: number;
  /** Primary category (legacy) */
  category: 'fast' | 'balanced' | 'powerful' | 'vision' | 'audio' | 'embedding' | 'guard' | 'other';
  /** New: capabilities bitmask — which tasks this model supports */
  capabilities: ModelCapability[];
  /** New: free or paid tier */
  tier: ModelTier;
  /** Backward compat: is this model free? */
  is_free?: boolean;
  provider?: string;
  source_name?: string;
  source_kind?: 'groq' | 'openai-compatible' | 'opencode' | 'ollama' | 'gateway';
  base_url?: string;
  api_key_env?: string | null;
  source_model_id?: string;
  status?: 'active' | 'disabled' | 'offline' | 'unknown';
  is_active?: boolean;
}

// ─── Helper: infer capabilities from model ID ────────────

export function inferCapabilities(modelId: string, category?: string): ModelCapability[] {
  const lower = modelId.toLowerCase();
  const caps: ModelCapability[] = [];

  // Always has chat capability unless special-purpose
  if (!lower.includes('guard') && !lower.includes('safeguard') && !lower.includes('embed') && !lower.includes('whisper') && !lower.includes('tts')) {
    caps.push('chat');
  }

  // Code capability
  if (lower.includes('codex') || lower.includes('coder') || lower.includes('deepseek') || lower.includes('qwen3') || lower.includes('claude-sonnet') || lower.includes('claude-opus') || lower.includes('gpt-5') || lower.includes('big-pickle') || lower.includes('mimo') || lower.includes('nemotron') || lower.includes('compound')) {
    caps.push('code');
  }

  // Reasoning capability
  if (lower.includes('deepseek') || lower.includes('reason') || lower.includes('thinking') || lower.includes('qwq') || lower.includes('kimi') || lower.includes('gpt-5.5') || lower.includes('claude-opus') || lower.includes('o1') || lower.includes('o3') || lower.includes('gemini-2.5-pro')) {
    caps.push('reasoning');
  }

  // Fast capability
  if (lower.includes('mini') || lower.includes('flash') || lower.includes('haiku') || lower.includes('8b') || lower.includes('1b') || lower.includes('instant') || lower.includes('nano') || lower.includes('small') || category === 'fast') {
    caps.push('fast');
  }

  // Vision capability
  if (lower.includes('vision') || lower.includes('gpt-4o') || lower.includes('claude-sonnet') || lower.includes('claude-opus') || lower.includes('gemini') || lower.includes('llama-4') || lower.includes('llama-3.2-11b') || lower.includes('llama-3.2-90b')) {
    caps.push('vision');
  }

  // Audio capability
  if (lower.includes('whisper') || lower.includes('tts') || lower.includes('audio') || lower.includes('orpheus')) {
    caps.push('audio');
  }

  // Embedding capability
  if (lower.includes('embed') || lower.includes('nomic')) {
    caps.push('embedding');
  }

  // Guard capability
  if (lower.includes('guard') || lower.includes('safeguard')) {
    caps.push('guard');
  }

  if (caps.length === 0) caps.push('other');
  return caps;
}

export function inferTier(modelId: string, isFree?: boolean): ModelTier {
  if (isFree === true) return 'free';
  const lower = modelId.toLowerCase();
  if (lower.endsWith('-free')) return 'free';
  if (lower.includes('free')) return 'free';
  return 'paid';
}

// ─── Rate Limiting ───────────────────────────────────────

export interface RateLimitState {
  model: string;
  rpm: number;
  tpm: number;
  current_rpm: number;
  current_tpm: number;
  resets_in_seconds: number;
}

export interface ServerStatus {
  status: 'ok' | 'degraded';
  uptime: number;
  models_count: number;
  total_requests: number;
  auto_select: boolean;
  memory_mb: number;
}

export interface DashboardData {
  models: ModelMeta[];
  logs: LogEntry[];
  status: ServerStatus;
  rate_limits: RateLimitState[];
}

// ─── Agent & RAG Types ────────────────────────────────────
export interface AgentFlags {
  type: 'chat' | 'code' | 'tool' | 'error';
  execute?: boolean;
  language?: string;
  safety?: 'safe' | 'unsafe' | 'unknown';
}

export interface AgentResponse {
  content: string;
  model: string;
  flags: AgentFlags;
  ragUsed: boolean;
  toolResults?: Record<string, unknown>[];
  durationMs: number;
}

export interface RouteDecision {
  model: string;
  category: string;
  needsRag: boolean;
  confidence: number;
  capabilities?: ModelCapability[];
  tier?: ModelTier;
}

export interface ProjectScanResult {
  tree: string;
  files: { path: string; type: 'source' | 'config' | 'doc' | 'test'; summary: string }[];
  dependencies: Record<string, string>;
}

export interface Permission {
  directory: string;
  grantedAt: number;
  scope: 'scan' | 'write' | 'execute';
  signature?: string;
}
