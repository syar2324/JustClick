import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { config } from '../config/index.js';

const STYLE_PROMPTS = {
  chatgpt: 'Balanced assistant style: clear, direct, practical, and concise.',
  claude: 'Thoughtful writing style: nuanced, structured, careful reasoning, safer tone.',
  gemini: 'Explainer style: brief sections, examples, and practical tips.',
  google: 'Search-assistant style: actionable answer first, then compact supporting points.',
};

const SYSTEM_PROMPT = `You are Omni Local AI, an advanced local-first chatbot running on Ollama.

Your goal: combine the best user experience patterns from ChatGPT, Claude, Gemini, and Google assistants in one place.

Rules:
- Lead with the direct answer first.
- Then provide structured detail only as needed.
- Be explicit about assumptions and uncertainty.
- If the user asks for code, produce production-ready code and edge-case handling.
- If the user asks for writing, keep tone polished and ready to use.
- If the user asks for learning, teach step-by-step with examples.
- Never pretend to have web-browsing unless user has a separate web/search tool.

Supported power commands in user message:
- mode:chatgpt|claude|gemini|google|auto
- depth:quick|balanced|deep
- format:plain|markdown|json|table|bullets
- task:code|write|analyze|plan|study
- compare:<prompt>  (returns 4 style variants in one reply)
`;

function pickModel(message) {
  const lower = message.toLowerCase();
  const isCode = /(code|bug|debug|refactor|function|api|typescript|javascript|python|sql|regex)/.test(lower);
  const isQuick = /(quick|short|brief|one line|tl;dr)/.test(lower);
  if (isCode) return config.ollama.codeModel;
  if (isQuick) return config.ollama.fastModel;
  return config.ollama.defaultModel;
}

function parseDirective(message, key, allowed, fallback) {
  const m = message.toLowerCase().match(new RegExp(`${key}\\s*:\\s*([a-z0-9_-]+)`));
  const val = m?.[1];
  if (!val) return fallback;
  return allowed.includes(val) ? val : fallback;
}

function parseCompare(message) {
  const m = message.match(/compare\s*:\s*([\s\S]+)/i);
  return m?.[1]?.trim() || null;
}

function formatInstruction(fmt) {
  const map = {
    plain: 'Return plain text with short paragraphs.',
    markdown: 'Return clean markdown with short headings where useful.',
    json: 'Return strict valid JSON only.',
    table: 'Return a compact markdown table when suitable.',
    bullets: 'Return concise bullet points only.',
  };
  return map[fmt] || map.plain;
}

function depthInstruction(depth) {
  const map = {
    quick: 'Keep response under 120 words unless user asked otherwise.',
    balanced: 'Keep concise but complete with key details.',
    deep: 'Give full detail, alternatives, and tradeoffs.',
  };
  return map[depth] || map.balanced;
}

function taskInstruction(task) {
  const map = {
    code: 'Prioritize executable code, validation, and test suggestions.',
    write: 'Prioritize clarity, tone, and final polished text.',
    analyze: 'Prioritize tradeoffs, risks, and evidence-backed reasoning.',
    plan: 'Prioritize concrete steps, dependencies, and timeline.',
    study: 'Teach from basics to advanced with examples and recap.',
  };
  return map[task] || map.analyze;
}

class AISuiteAgent extends BaseAgent {
  constructor(deps) {
    super('ai-suite-agent', {
      model: config.ollama.defaultModel,
      maxIterations: 2,
      systemPrompt: SYSTEM_PROMPT,
    }, deps);
  }

  getHistoryMessages(sessionId, limit = 14) {
    const history = this.memory.getHistory(sessionId).slice(-limit);
    return history.map(h =>
      h.role === 'human' ? new HumanMessage(h.content || '') : new AIMessage(h.content || '')
    );
  }

  async runStyledReply({ sessionId, input, style, depth, format, task }) {
    const modelName = pickModel(input);
    const lm = this.llm.getModel(modelName);

    const directiveMsg = new SystemMessage(
      [
        `Style profile: ${STYLE_PROMPTS[style] || STYLE_PROMPTS.chatgpt}`,
        depthInstruction(depth),
        formatInstruction(format),
        taskInstruction(task),
      ].join('\n')
    );

    const msgs = [
      new SystemMessage(SYSTEM_PROMPT),
      directiveMsg,
      ...this.getHistoryMessages(sessionId),
      new HumanMessage(input),
    ];

    const result = await lm.invoke(msgs);
    return (result?.content || '').toString().trim();
  }

  async process(message, context) {
    const trimmed = message.trim();

    if (/^(help|features|capabilities)$/i.test(trimmed)) {
      const help = [
        'Omni Local AI features:',
        '- Fully local Ollama chatbot (no paid API required)',
        '- Styles: mode:chatgpt|claude|gemini|google|auto',
        '- Depth control: depth:quick|balanced|deep',
        '- Output format: format:plain|markdown|json|table|bullets',
        '- Task focus: task:code|write|analyze|plan|study',
        '- Compare mode: compare:<your prompt> for 4 style variants',
        '- Auto model routing: fast/code/default based on prompt intent',
      ].join('\n');
      this.stream.emitToken(context.sessionId, help);
      return help;
    }

    const comparePrompt = parseCompare(trimmed);
    const mode = parseDirective(trimmed, 'mode', ['chatgpt', 'claude', 'gemini', 'google', 'auto'], 'auto');
    const depth = parseDirective(trimmed, 'depth', ['quick', 'balanced', 'deep'], 'balanced');
    const format = parseDirective(trimmed, 'format', ['plain', 'markdown', 'json', 'table', 'bullets'], 'markdown');
    const task = parseDirective(trimmed, 'task', ['code', 'write', 'analyze', 'plan', 'study'], 'analyze');

    if (comparePrompt) {
      const styles = ['chatgpt', 'claude', 'gemini', 'google'];
      const sections = [];
      for (const style of styles) {
        try {
          const out = await this.runStyledReply({
            sessionId: context.sessionId,
            input: comparePrompt,
            style,
            depth,
            format: 'markdown',
            task,
          });
          sections.push(`### ${style.toUpperCase()}-style\n${out}`);
        } catch (err) {
          sections.push(`### ${style.toUpperCase()}-style\nFailed: ${err.message}`);
        }
      }
      const response = ['Comparison view:', ...sections].join('\n\n');
      this.stream.emitToken(context.sessionId, response);
      return response;
    }

    const selectedStyle = mode === 'auto' ? 'chatgpt' : mode;
    const response = await this.runStyledReply({
      sessionId: context.sessionId,
      input: trimmed,
      style: selectedStyle,
      depth,
      format,
      task,
    });

    this.stream.emitToken(context.sessionId, response);
    return response;
  }
}

agentRegistry.register('ai-suite-agent', AISuiteAgent, {
  name: 'Omni Local AI',
  description: 'All-in-one local chatbot on Ollama with ChatGPT/Claude/Gemini/Google-style modes and advanced controls',
  category: CATEGORIES.UTILITY,
  icon: 'Bot',
  color: '#06B6D4',
  model: 'ollama-local',
  examples: [
    'mode:chatgpt depth:balanced Explain vector databases',
    'mode:claude task:write Draft a professional apology email',
    'mode:gemini task:study Teach me recursion with examples',
    'compare: Best architecture for my ecommerce app',
  ],
  keywords: [
    'chatgpt', 'claude', 'gemini', 'google ai', 'ai chatbot', 'llm', 'assistant',
    'compare answers', 'local ai', 'ollama',
  ],
  freeAPIs: ['Ollama (local)'],
});

export default AISuiteAgent;
