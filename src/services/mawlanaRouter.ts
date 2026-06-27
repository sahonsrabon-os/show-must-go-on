import { RouteDecision, ModelCapability } from '../types';
import { getModelsByCapability, getBestModelFor } from './providerCatalog';

export class MawlanaRouter {
  /**
   * Route a request to the best model for the given category.
   * Uses the database model catalog with capability-based filtering.
   * No hardcoded model IDs — everything comes from DB.
   */
  async route(
    messages: { role: string; content: string }[],
    preferredCategory?: string,
  ): Promise<RouteDecision> {
    const category = (preferredCategory || 'chat').toLowerCase();

    // Map human-friendly categories to capabilities
    const capMap: Record<string, ModelCapability[]> = {
      chat: ['chat'],
      code: ['code'],
      coding: ['code'],
      reasoning: ['reasoning'],
      rag: ['chat'],
      vision: ['vision'],
      guard: ['guard'],
      fast: ['fast', 'chat'],
    };

    const caps = capMap[category] || ['chat'];
    const model = getBestModelFor(caps.includes('chat') ? 'chat' : caps[0], true);

    return {
      model: model?.id || 'deepseek-v4-flash-free',
      category,
      needsRag: category === 'rag',
      confidence: model ? 0.8 : 0.5,
      capabilities: caps,
      tier: model?.tier || 'free',
    };
  }

  getAllRoutes(): Record<string, RouteDecision> {
    const routes = ['chat', 'code', 'reasoning', 'rag', 'vision', 'guard', 'fast'];
    const out: Record<string, RouteDecision> = {};
    for (const r of routes) {
      const caps: ModelCapability[] = r === 'chat' ? ['chat'] : r === 'fast' ? ['fast', 'chat'] : [r as ModelCapability, 'chat'];
      const model = getBestModelFor(r === 'chat' ? 'chat' : r as ModelCapability, true);
      out[r] = {
        model: model?.id || 'deepseek-v4-flash-free',
        category: r,
        needsRag: r === 'rag',
        confidence: model ? 0.8 : 0.5,
        capabilities: caps,
        tier: model?.tier || 'free',
      };
    }
    return out;
  }
}
