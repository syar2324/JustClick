import { conversationRepo } from '../database/sqlite/repositories/ConversationRepo.js';

export class MemoryManager {
  getHistory(sessionId, limit = 10) {
    const messages = conversationRepo.getMessages(sessionId, limit * 2);
    return messages.slice(-limit * 2).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'human',
      content: m.content,
    }));
  }

  saveMessage(sessionId, role, content, agentId, model) {
    return conversationRepo.addMessage({ sessionId, role, content, agentId, model });
  }

  createSession(agentId = null) {
    return conversationRepo.createSession(agentId);
  }

  getSession(sessionId) {
    return conversationRepo.getSession(sessionId);
  }

  ensureSession(sessionId, agentId = null) {
    const existing = conversationRepo.getSession(sessionId);
    if (!existing) return conversationRepo.createSession(agentId);
    return sessionId;
  }
}

export const memoryManager = new MemoryManager();
