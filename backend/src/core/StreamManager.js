class StreamManager {
  constructor() {
    this.io = null;
  }

  init(io) {
    this.io = io;
  }

  emitToken(sessionId, token) {
    if (this.io) this.io.to(sessionId).emit('chat:token', { token, sessionId });
  }

  emitToolCall(sessionId, toolName, input, status = 'pending') {
    if (this.io) this.io.to(sessionId).emit('chat:tool', { toolName, input, status, sessionId });
  }

  emitDone(sessionId, messageId) {
    if (this.io) this.io.to(sessionId).emit('chat:done', { sessionId, messageId });
  }

  emitError(sessionId, error) {
    if (this.io) this.io.to(sessionId).emit('chat:error', { error: error.message || error, sessionId });
  }

  emitAgentSwitch(sessionId, agentId, agentName) {
    if (this.io) this.io.to(sessionId).emit('chat:agent', { agentId, agentName, sessionId });
  }

  emitUI(sessionId, agentId, type, data) {
    if (this.io) this.io.to(sessionId).emit('chat:ui', { sessionId, agentId, type, data });
  }
}

export const streamManager = new StreamManager();
