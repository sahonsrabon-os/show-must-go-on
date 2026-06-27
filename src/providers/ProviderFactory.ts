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
