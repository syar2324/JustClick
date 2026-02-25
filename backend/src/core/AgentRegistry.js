class AgentRegistry {
  constructor() {
    this.agents = new Map();
    this.metadata = new Map();
  }

  register(agentId, AgentClass, meta) {
    this.agents.set(agentId, AgentClass);
    this.metadata.set(agentId, {
      id: agentId,
      name: meta.name,
      description: meta.description,
      category: meta.category,
      icon: meta.icon || 'bot',
      color: meta.color || '#6366f1',
      model: meta.model,
      examples: meta.examples || [],
      tools: meta.tools || [],
      freeAPIs: meta.freeAPIs || [],
      keywords: meta.keywords || [],
    });
    console.log(`[Registry] Registered agent: ${agentId}`);
  }

  get(agentId) {
    return this.agents.get(agentId);
  }

  getMeta(agentId) {
    return this.metadata.get(agentId);
  }

  getAll() {
    return Array.from(this.metadata.values());
  }

  getByCategory(category) {
    return this.getAll().filter(m => m.category === category);
  }

  instantiate(agentId, deps) {
    const AgentClass = this.agents.get(agentId);
    if (!AgentClass) throw new Error(`Agent not found: ${agentId}`);
    return new AgentClass(deps);
  }

  has(agentId) {
    return this.agents.has(agentId);
  }

  getAllKeywords() {
    const map = {};
    for (const [id, meta] of this.metadata.entries()) {
      for (const kw of meta.keywords) {
        map[kw.toLowerCase()] = id;
      }
    }
    return map;
  }
}

export const agentRegistry = new AgentRegistry();
export const CATEGORIES = {
  COMMUNICATION: 'COMMUNICATION',
  RESEARCH: 'RESEARCH',
  PRODUCTIVITY: 'PRODUCTIVITY',
  MEDIA: 'MEDIA',
  FINANCE: 'FINANCE',
  UTILITY: 'UTILITY',
  SHOPPING: 'SHOPPING',
  TRAVEL: 'TRAVEL',
  HEALTH: 'HEALTH',
  DEVELOPER: 'DEVELOPER',
  FOOD: 'FOOD',
  LOCAL: 'LOCAL',
  JOBS: 'JOBS',
  SERVICES: 'SERVICES',
  LIFESTYLE: 'LIFESTYLE',
  LEARNING: 'LEARNING',
  FUN: 'FUN',
};
