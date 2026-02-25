import { Router } from 'express';
import { ollamaClient } from '../llm/OllamaClient.js';
import { agentRegistry } from '../core/AgentRegistry.js';

const router = Router();

router.get('/', async (req, res) => {
  const ollamaRunning = await ollamaClient.isRunning();
  const models = ollamaRunning ? await ollamaClient.listModels() : [];
  res.json({
    status: 'ok',
    ollama: { running: ollamaRunning, models: models.map(m => m.name) },
    agents: { count: agentRegistry.getAll().length },
    timestamp: new Date().toISOString(),
  });
});

router.get('/models', async (req, res) => {
  const models = await ollamaClient.listModels();
  res.json({ models });
});

router.post('/models/pull', async (req, res) => {
  const { model } = req.body;
  if (!model) return res.status(400).json({ error: 'model name required' });
  try {
    await ollamaClient.pullModel(model);
    res.json({ success: true, message: `Pulling ${model}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
