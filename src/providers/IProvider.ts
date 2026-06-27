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
