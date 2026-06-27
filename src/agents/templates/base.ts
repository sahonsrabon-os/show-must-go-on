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
