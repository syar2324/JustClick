import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { agentAPI } from '../api/agentAPI.js';

export const useChatStore = create((set, get) => ({
  sessions: {},
  activeSessionId: null,
  messages: {},
  isStreaming: false,
  streamingContent: '',
  streamingAgentId: null,
  activeToolCall: null,
  pendingUIPayload: null,

  createSession: () => {
    const id = uuidv4();
    set(s => ({
      sessions: { ...s.sessions, [id]: { id, title: 'New Chat', createdAt: Date.now() } },
      messages: { ...s.messages, [id]: [] },
      activeSessionId: id,
    }));
    return id;
  },

  setActiveSession: (id) => set({ activeSessionId: id }),

  loadSession: async (sessionId) => {
    try {
      const msgs = await agentAPI.getMessages(sessionId);
      set(s => ({
        messages: { ...s.messages, [sessionId]: msgs },
        activeSessionId: sessionId,
      }));
    } catch {}
  },

  addMessage: (sessionId, msg) => {
    set(s => ({
      messages: {
        ...s.messages,
        [sessionId]: [...(s.messages[sessionId] || []), { id: uuidv4(), ...msg, createdAt: Date.now() }],
      },
    }));
  },

  startStreaming: (agentId) => set({ isStreaming: true, streamingContent: '', streamingAgentId: agentId }),

  appendToken: (token) => set(s => ({ streamingContent: s.streamingContent + token })),

  finalizeStream: (sessionId) => {
    const { streamingContent, streamingAgentId, pendingUIPayload } = get();
    if (streamingContent || pendingUIPayload) {
      set(s => ({
        messages: {
          ...s.messages,
          [sessionId]: [...(s.messages[sessionId] || []), {
            id: uuidv4(),
            role: 'assistant',
            content: streamingContent || '',
            agentId: streamingAgentId,
            uiPayload: pendingUIPayload || null,
            createdAt: Date.now(),
          }],
        },
      }));
    }
    set({ isStreaming: false, streamingContent: '', streamingAgentId: null, activeToolCall: null, pendingUIPayload: null });
  },

  setToolCall: (toolCall) => set({ activeToolCall: toolCall }),

  setUIPayload: (payload) => set({ pendingUIPayload: payload }),

  deleteSession: async (sessionId) => {
    await agentAPI.deleteSession(sessionId);
    set(s => {
      const sessions = { ...s.sessions };
      const messages = { ...s.messages };
      delete sessions[sessionId];
      delete messages[sessionId];
      const activeSessionId = s.activeSessionId === sessionId ? null : s.activeSessionId;
      return { sessions, messages, activeSessionId };
    });
  },
}));
