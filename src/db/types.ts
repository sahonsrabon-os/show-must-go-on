/**
 * 🧟 ZombieCoder — Provider, Model & Agent Types (DB Design)
 * 
 * ভাইয়ার আর্কিটেকচার অনুযায়ী:
 *   • Provider → ID, Name, API, Endpoint
 *   • Model → Provider relation, capabilities
 *   • Agent → Template-based, DB with fallback to defaults
 *   • Normalizer → সব provider-কে ইউনিফাইড ফরম্যাটে
 * 
 * DB টেবিলগুলো: provider → model → agent → template
 * DB বন্ধ থাকলেও templates DEFAULT হিসেবে কাজ করবে
 */

// ════════════════════════════════════════════════
// PROVIDER TABLE
// ════════════════════════════════════════════════
export interface DbProvider {
  id: string;              // UUID — primary key
  name: string;            // "OpenCode Zen", "Groq"
  type: ProviderType;      // 'opencode' | 'groq' | 'ollama' | 'openai' | 'gemini'
  status: ProviderStatus;  // 'active' | 'inactive' | 'error'
  isDefault: boolean;      // fallback priority marker
  endpoint: string | null; // API endpoint URL
  apiKeyEnvVar: string | null; // Environment variable name for API key
  config: string;          // JSON — extra config (rate limits, etc.)
  priority: number;        // Lower = higher priority in fallback chain
  lastHealthCheck: string | null; // ISO timestamp
  latencyMs: number | null;
  errorCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProviderType = 'opencode' | 'groq' | 'ollama' | 'openai' | 'gemini';
export type ProviderStatus = 'active' | 'inactive' | 'error';

// ════════════════════════════════════════════════
// MODEL TABLE
// ════════════════════════════════════════════════
export interface DbModel {
  id: string;              // UUID
  name: string;            // "deepseek-v4-flash-free", "llama-3.3-70b-versatile"
  providerId: string;      // FK → DbProvider.id
  provider: string;        // Denormalized: "OpenCode", "Groq" (for quick access)
  version: string;         // "1.0.0"
  status: ModelStatus;     // 'active' | 'deprecated' | 'beta'
  capabilities: string;    // JSON — ["chat", "streaming", "tool-calling", "reasoning"]
  contextWindow: number;   // token limit
  pricing: string;         // JSON — {input: 0.0, output: 0.0} per 1K tokens
  description: string | null;
  metadata: string;        // JSON — flexible extra fields
  createdAt: string;
  updatedAt: string;
}

export type ModelStatus = 'active' | 'deprecated' | 'beta';

// ════════════════════════════════════════════════
// AGENT TABLE
// ════════════════════════════════════════════════
export interface DbAgent {
  id: string;              // UUID
  name: string;            // "ZombieCoder Dev Agent", "Chat Assistant"
  type: AgentType;         // 'editor' | 'chat' | 'cli' | 'debug' | 'orchestrator'
  status: AgentStatus;     // 'active' | 'inactive' | 'maintenance'
  personaName: string;     // Display name
  systemPrompt: string;    // Full system prompt
  description: string;
  providerId: string | null; // FK → if null, use system default
  modelOverride: string | null; // If null, use provider default
  templateId: string | null; // FK → AgentTemplate (for DB-sourced templates)
  config: string;          // JSON — temperature, maxTokens, capabilities
  createdAt: string;
  updatedAt: string;
}

export type AgentType = 'editor' | 'chat' | 'cli' | 'debug' | 'orchestrator';
export type AgentStatus = 'active' | 'inactive' | 'maintenance';

// ════════════════════════════════════════════════
// AGENT TEMPLATE TABLE
// ════════════════════════════════════════════════
export interface DbAgentTemplate {
  id: string;
  name: string;            // "chat", "editor", "cli"
  type: string;            // "chat", "editor", etc.
  description: string;
  category: string;        // "general", "coding", "creative", "analytical"
  systemPrompt: string;    // Template prompt with {{variables}}
  defaultConfig: string;   // JSON — default temperature, maxTokens, etc.
  isSystem: boolean;       // System templates can't be deleted
  inputVariables: string;  // JSON — ["name", "type", "description"]
  createdAt: string;
  updatedAt: string;
}

// ════════════════════════════════════════════════
// PROVIDER-MODEL RESOLVER
// ════════════════════════════════════════════════
// When user says/selects a model name, we need to:
//   1. Look up the model in DbModel table
//   2. Find the associated provider (DbProvider)
//   3. Route the request to that provider
//   4. Normalize the response via Haq Mawla normalizer
//   5. Return unified format to agent
//
// Chain: User → Model Select → Provider Route → API Call
//        → Haq Mawla Normalizer → Unified Response → Agent

// ════════════════════════════════════════════════
// FALLBACK LOGIC (When DB is unavailable)
// ════════════════════════════════════════════════
// If DB is down:
//   1. Use templateRegistry (built-in templates)
//   2. Use ProviderFactory with environment-configured providers
//   3. Use Haq Mawla's fallback response chain
//   4. Always return normalized format
//
// This ensures the system NEVER goes completely blind.
