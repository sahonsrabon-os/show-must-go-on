/**
 * 🧟 ZombieCoder — In-Memory Database (Fallback Layer)
 * 
 * যখন Prisma/SQLite DB পাওয়া যায় না, তখন এই in-memory store কাজ করে।
 * পুরো Provider + Model + Agent + Template system কে support করে।
 * 
 * ভাইয়ার আর্কিটেকচার: "DB থাকলে DB থেকে, না থাকলে Default"
 */

import type { DbProvider, DbModel, DbAgent, DbAgentTemplate } from './types';

// ─── In-Memory Stores ─────────────────────────────────────
const providers = new Map<string, DbProvider>();
const models = new Map<string, DbModel>();
const agents = new Map<string, DbAgent>();
const templates = new Map<string, DbAgentTemplate>();
let dbAvailable = false;

// ─── Default Data (Hardcoded Fallback) ─────────────────────
function seedDefaults(): void {
  // Default Providers
  const defaultProviders: DbProvider[] = [
    {
      id: 'provider-opencode', name: 'OpenCode Zen', type: 'opencode',
      status: 'active', isDefault: true, endpoint: 'https://opencode.ai/zen/v1',
      apiKeyEnvVar: 'OPENCODE_API_KEY', config: '{}', priority: 1,
      lastHealthCheck: null, latencyMs: null, errorCount: 0, lastError: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    },
    {
      id: 'provider-groq', name: 'Groq', type: 'groq',
      status: 'active', isDefault: false, endpoint: 'https://api.groq.com/openai/v1',
      apiKeyEnvVar: 'GROQ_API_KEY', config: '{}', priority: 2,
      lastHealthCheck: null, latencyMs: null, errorCount: 0, lastError: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    },
  ];
  for (const p of defaultProviders) providers.set(p.id, p);

  // Default Models
  const defaultModels: DbModel[] = [
    { id: 'model-deepseek', name: 'deepseek-v4-flash-free', providerId: 'provider-opencode',
      provider: 'OpenCode', version: '1.0', status: 'active',
      capabilities: JSON.stringify(['chat', 'streaming', 'reasoning']),
      contextWindow: 128000, pricing: '{"input":0,"output":0}', description: 'Free DeepSeek model via OpenCode',
      metadata: '{}', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'model-big-pickle', name: 'big-pickle', providerId: 'provider-opencode',
      provider: 'OpenCode', version: '1.0', status: 'active',
      capabilities: JSON.stringify(['chat', 'streaming']),
      contextWindow: 128000, pricing: '{"input":0,"output":0}', description: 'Big Pickle model via OpenCode',
      metadata: '{}', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'model-llama', name: 'llama-3.3-70b-versatile', providerId: 'provider-groq',
      provider: 'Groq', version: '1.0', status: 'active',
      capabilities: JSON.stringify(['chat', 'streaming', 'tool-calling']),
      contextWindow: 32768, pricing: '{"input":0,"output":0}', description: 'Llama 3.3 70B via Groq',
      metadata: '{}', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  ];
  for (const m of defaultModels) models.set(m.id, m);

  // Default Agent Templates
  const defaultTemplates: DbAgentTemplate[] = [
    { id: 'tmpl-chat', name: 'chat', type: 'chat', description: 'Conversational AI assistant',
      category: 'general', systemPrompt: 'You are ZombieCoder Chat Assistant...',
      defaultConfig: '{"maxTokens":2048,"temperature":0.8}', isSystem: true,
      inputVariables: '[]', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'tmpl-editor', name: 'editor', type: 'editor', description: 'Code development agent',
      category: 'coding', systemPrompt: 'You are ZombieCoder Editor Agent...',
      defaultConfig: '{"maxTokens":4096,"temperature":0.3}', isSystem: true,
      inputVariables: '[]', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  ];
  for (const t of defaultTemplates) templates.set(t.id, t);
}

// Seed once
seedDefaults();

// ─── Public API ────────────────────────────────────────────
export const MemoryDb = {
  // Status
  isAvailable: () => dbAvailable,
  setAvailable: (v: boolean) => { dbAvailable = v; },

  // Providers
  getProvider: (id: string) => providers.get(id),
  getProviders: () => Array.from(providers.values()),
  upsertProvider: (p: DbProvider) => { providers.set(p.id, p); },
  deleteProvider: (id: string) => providers.delete(id),

  // Models
  getModel: (id: string) => models.get(id),
  getModels: () => Array.from(models.values()),
  getModelsByProvider: (providerId: string) => Array.from(models.values()).filter(m => m.providerId === providerId),
  upsertModel: (m: DbModel) => { models.set(m.id, m); },

  // Agents
  getAgent: (id: string) => agents.get(id),
  getAgents: () => Array.from(agents.values()),
  upsertAgent: (a: DbAgent) => { agents.set(a.id, a); },
  deleteAgent: (id: string) => agents.delete(id),

  // Templates
  getTemplate: (id: string) => templates.get(id),
  getTemplates: () => Array.from(templates.values()),
  getTemplateByName: (name: string) => Array.from(templates.values()).find(t => t.name === name),
  upsertTemplate: (t: DbAgentTemplate) => { templates.set(t.id, t); },

  // Resolve: model name → provider
  resolveModel(modelName: string): { model: DbModel | undefined; provider: DbProvider | undefined } {
    const model = Array.from(models.values()).find(m => m.name === modelName);
    if (!model) return { model: undefined, provider: undefined };
    const provider = providers.get(model.providerId);
    return { model, provider };
  },

  // Resolve: agent → template → config
  resolveAgent(agentId: string): { agent: DbAgent | undefined; template: DbAgentTemplate | undefined } {
    const agent = agents.get(agentId);
    if (!agent) return { agent: undefined, template: undefined };
    const template = agent.templateId ? templates.get(agent.templateId) : undefined;
    return { agent, template };
  },

  // Reset (for testing)
  reset: () => { providers.clear(); models.clear(); agents.clear(); templates.clear(); seedDefaults(); },
};
