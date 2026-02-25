import { createReactAgent } from 'langchain/agents';
import { AgentExecutor } from 'langchain/agents';
import { ChatPromptTemplate, MessagesPlaceholder } from '@langchain/core/prompts';
import { HumanMessage, AIMessage } from '@langchain/core/messages';

export class BaseAgent {
  constructor(id, agentConfig, deps) {
    this.id = id;
    this.model = agentConfig.model;
    this.maxIterations = agentConfig.maxIterations || 10;
    this.tools = [];
    this.systemPrompt = agentConfig.systemPrompt || 'You are a helpful AI assistant.';

    this.llm = deps.ollamaClient;
    this.memory = deps.memoryManager;
    this.stream = deps.streamManager;
    this.cache = deps.cacheManager;
  }

  async initialize() {}

  emitUI(sessionId, type, data) {
    this.stream.emitUI(sessionId, this.id, type, data);
  }

  getLanguageModel() {
    return this.llm.getModel(this.model);
  }

  buildPrompt() {
    return ChatPromptTemplate.fromMessages([
      ['system', this.systemPrompt],
      new MessagesPlaceholder('chat_history'),
      ['human', '{input}'],
      new MessagesPlaceholder('agent_scratchpad'),
    ]);
  }

  async buildExecutor() {
    const lm = this.getLanguageModel();
    const prompt = this.buildPrompt();

    if (this.tools.length === 0) {
      return null;
    }

    const agent = await createReactAgent({ llm: lm, tools: this.tools, prompt });
    return new AgentExecutor({
      agent,
      tools: this.tools,
      maxIterations: this.maxIterations,
      handleParsingErrors: true,
      verbose: false,
    });
  }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h =>
      h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content)
    );

    if (this.tools.length > 0) {
      try {
        const executor = await this.buildExecutor();
        let fullResponse = '';

        if (executor) {
          const stream = await executor.stream({
            input: message,
            chat_history: historyMessages,
          });

          for await (const chunk of stream) {
            if (chunk.intermediateSteps) {
              for (const step of chunk.intermediateSteps) {
                this.stream.emitToolCall(
                  context.sessionId,
                  step.action?.tool || 'tool',
                  step.action?.toolInput || {},
                  'running'
                );
              }
            }
            if (chunk.output) {
              fullResponse = chunk.output;
            }
          }

          return fullResponse || 'I could not generate a response.';
        }
      } catch (err) {
        console.error(`[${this.id}] Executor error:`, err.message);
      }
    }

    // Fallback: direct LLM call with streaming
    const msgs = [
      ...historyMessages,
      new HumanMessage(message),
    ];

    let fullResponse = '';
    const stream = await lm.stream(msgs);
    for await (const chunk of stream) {
      const token = chunk.content || '';
      if (token) {
        fullResponse += token;
        this.stream.emitToken(context.sessionId, token);
      }
    }
    return fullResponse;
  }
}
