import { agentRegistry } from './AgentRegistry.js';
import { agentRouter } from './AgentRouter.js';
import { memoryManager } from './MemoryManager.js';
import { streamManager } from './StreamManager.js';
import { cacheManager } from '../database/cache/CacheManager.js';
import { ollamaClient } from '../llm/OllamaClient.js';
import { conversationRepo } from '../database/sqlite/repositories/ConversationRepo.js';
import { v4 as uuidv4 } from 'uuid';

const agentInstances = new Map();

function getDeps() {
  return { ollamaClient, memoryManager, streamManager, cacheManager };
}

async function getAgent(agentId) {
  if (!agentInstances.has(agentId)) {
    const instance = agentRegistry.instantiate(agentId, getDeps());
    await instance.initialize();
    agentInstances.set(agentId, instance);
  }
  return agentInstances.get(agentId);
}

export async function chat({ message, sessionId, agentId: forceAgentId }) {
  // Ensure session exists
  if (!sessionId) sessionId = uuidv4();
  memoryManager.ensureSession(sessionId);

  // Route to appropriate agent
  const agentId = forceAgentId && agentRegistry.has(forceAgentId)
    ? forceAgentId
    : agentRouter.route(message);

  const meta = agentRegistry.getMeta(agentId);

  // Notify client which agent is handling
  streamManager.emitAgentSwitch(sessionId, agentId, meta?.name || agentId);

  // Save user message
  memoryManager.saveMessage(sessionId, 'user', message, agentId, null);

  try {
    const agent = await getAgent(agentId);
    const response = await agent.process(message, { sessionId, agentId });

    // Save assistant response
    const msgId = memoryManager.saveMessage(sessionId, 'assistant', response, agentId, agent.model);

    // Auto-title session from first user message
    const session = conversationRepo.getSession(sessionId);
    if (!session?.title) {
      const title = message.slice(0, 50) + (message.length > 50 ? '...' : '');
      conversationRepo.updateSessionTitle(sessionId, title);
    }

    streamManager.emitDone(sessionId, msgId);
    return { response, agentId, sessionId, agentName: meta?.name };
  } catch (err) {
    console.error(`[Orchestrator] Error in agent ${agentId}:`, err);
    streamManager.emitError(sessionId, err);
    throw err;
  }
}

export async function initAllAgents() {
  console.log('[Orchestrator] Pre-warming agent instances...');
  const allMeta = agentRegistry.getAll();
  for (const meta of allMeta) {
    try {
      await getAgent(meta.id);
    } catch (err) {
      console.warn(`[Orchestrator] Could not init ${meta.id}:`, err.message);
    }
  }
  console.log(`[Orchestrator] ${agentInstances.size} agents ready.`);
}
