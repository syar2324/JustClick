import { create } from 'zustand';
import { agentAPI } from '../api/agentAPI.js';

export const useAgentStore = create((set, get) => ({
  agents: [],
  activeAgentId: 'chat-agent',
  ollamaStatus: 'unknown',
  availableModels: [],

  fetchAgents: async () => {
    try {
      const agents = await agentAPI.listAgents();
      set({ agents });
    } catch {}
  },

  checkOllama: async () => {
    try {
      const health = await agentAPI.getHealth();
      set({
        ollamaStatus: health.ollama.running ? 'online' : 'offline',
        availableModels: health.ollama.models || [],
      });
    } catch {
      set({ ollamaStatus: 'offline' });
    }
  },

  setActiveAgent: (id) => set({ activeAgentId: id }),

  getAgent: (id) => get().agents.find(a => a.id === id),
}));
