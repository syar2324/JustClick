import { Router } from 'express';
import { chat } from '../core/AgentOrchestrator.js';
import { agentRegistry } from '../core/AgentRegistry.js';
import { conversationRepo } from '../database/sqlite/repositories/ConversationRepo.js';

const router = Router();

// List all agents
router.get('/', (req, res) => {
  res.json({ agents: agentRegistry.getAll() });
});

// Get agent details
router.get('/:agentId', (req, res) => {
  const meta = agentRegistry.getMeta(req.params.agentId);
  if (!meta) return res.status(404).json({ error: 'Agent not found' });
  res.json(meta);
});

// Main chat endpoint
router.post('/chat', async (req, res) => {
  const { message, sessionId, agentId } = req.body;
  if (!message?.trim()) return res.status(400).json({ error: 'message is required' });

  try {
    const result = await chat({ message: message.trim(), sessionId, agentId });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Agent-specific chat
router.post('/:agentId/chat', async (req, res) => {
  const { message, sessionId } = req.body;
  const agentId = req.params.agentId;
  if (!message?.trim()) return res.status(400).json({ error: 'message is required' });

  try {
    const result = await chat({ message: message.trim(), sessionId, agentId });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sessions
router.get('/sessions/list', (req, res) => {
  res.json({ sessions: conversationRepo.listSessions() });
});

router.get('/sessions/:id/messages', (req, res) => {
  const messages = conversationRepo.getMessages(req.params.id, 100);
  res.json({ messages });
});

router.delete('/sessions/:id', (req, res) => {
  conversationRepo.deleteSession(req.params.id);
  res.json({ success: true });
});

export default router;
