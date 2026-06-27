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
