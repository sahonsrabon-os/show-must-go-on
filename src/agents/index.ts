/**
 * 🧟 ZombieCoder Agent System — মূল ইন্টিগ্রেশন পয়েন্ট
 * 
 * LangChainAgent-এর ৫টি রিয়েল এজেন্ট + টুলস + মেমোরি
 * Haq Mawla templates-এর সাথে যুক্ত!
 * 
 * "এক্সিকিউশন হচ্ছে ফর্মালিটি — লজিক ঠিক থাকলে এক্সিকিউশন হবেই"
 */

// ── Real Agents (from LangChainAgent) ─────────────────────
export { DevelopmentEngineerAgent } from './core/DevelopmentEngineerAgent';
export { DocumentationAgent } from './core/DocumentationAgent';
export { OperationsAgent } from './core/OperationsAgent';
export { QualityAssuranceAgent } from './core/QualityAssuranceAgent';
export { SolutionArchitectAgent } from './core/SolutionArchitectAgent';

// ── Tools ─────────────────────────────────────────────────
// DuckDuckGoSearch, FileTools, ShellTools are classes — import on demand
export { ToolRegistry } from './tools/ToolRegistry';

// ── Template Registry ─────────────────────────────────────
export { templateRegistry, TemplateRegistry } from './templates/registry';

// ── Agent Factory — creates agents from templates ─────────
import { TemplateRegistry, templateRegistry } from './templates/registry';

export class AgentFactory {
  private registry: TemplateRegistry;

  constructor() {
    this.registry = templateRegistry;
  }

  /** Create an agent from a template by name */
  createFromTemplate(templateName: string, config: Record<string, any>) {
    const template = this.registry.get(templateName);
    if (!template) throw new Error(`Template '${templateName}' not found`);
    // Returns the template itself — build functions give agent behavior
    return template;
  }

  /** List all available templates */
  listTemplates() {
    return this.registry.getAll().map(t => ({
      name: t.name,
      type: t.type,
      description: t.description,
      category: t.category,
    }));
  }
}
