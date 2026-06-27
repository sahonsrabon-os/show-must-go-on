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
