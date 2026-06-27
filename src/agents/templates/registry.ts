/**
 * 🧟 Template Registry — DB or Default
 * 
 * When DB is available: fetch templates from DB
 * When DB is unavailable: use built-in defaults
 * 
 * This ensures agents ALWAYS have a personality, even offline.
 */
import { IAgentTemplate } from './base';
import { ChatAgentTemplate } from './chat';
import { EditorAgentTemplate } from './editor';

// Built-in templates (fallback when DB is down)
const BUILT_IN_TEMPLATES: Record<string, IAgentTemplate> = {
  chat: new ChatAgentTemplate(),
  editor: new EditorAgentTemplate(),
};

export class TemplateRegistry {
  private dbAvailable = false;
  private dbTemplates: Map<string, IAgentTemplate> = new Map();

  setDbAvailable(available: boolean): void { this.dbAvailable = available; }

  registerFromDb(name: string, template: IAgentTemplate): void {
    this.dbTemplates.set(name, template);
  }

  get(name: string): IAgentTemplate | undefined {
    // Priority: DB → Built-in
    if (this.dbAvailable && this.dbTemplates.has(name)) {
      return this.dbTemplates.get(name);
    }
    return BUILT_IN_TEMPLATES[name];
  }

  getAll(): IAgentTemplate[] {
    const builtIn = Object.values(BUILT_IN_TEMPLATES);
    const dbTemplates = this.dbAvailable ? [...this.dbTemplates.values()] : [];
    return [...builtIn, ...dbTemplates];
  }
}

export const templateRegistry = new TemplateRegistry();
