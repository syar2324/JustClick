import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useChatStore } from '../../store/useChatStore.js';
import { useAgentStore } from '../../store/useAgentStore.js';
import { useSocket } from '../../hooks/useSocket.js';
import { agentAPI } from '../../api/agentAPI.js';
import { MessageBubble } from './MessageBubble.jsx';
import { AgentIcon } from '../shared/AgentIcon.jsx';
import { Send, Paperclip, Wrench, Bot, X } from 'lucide-react';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';

function ToolCallBadge({ toolCall }) {
  if (!toolCall) return null;
  return (
    <div className="mx-4 mb-2 flex items-center gap-2 px-3 py-2 bg-yellow-900/30 border border-yellow-700/40 rounded-lg text-xs text-yellow-400">
      <Wrench size={12} className="animate-spin" />
      Using tool: <span className="font-mono">{toolCall.toolName}</span>
    </div>
  );
}

function StreamingBubble({ content, agentId }) {
  const { getAgent } = useAgentStore();
  const agent = agentId ? getAgent(agentId) : null;

  return (
    <div className="flex gap-3 px-4 py-3">
      <div
        className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center mt-0.5"
        style={{ backgroundColor: (agent?.color || '#6366f1') + '33', color: agent?.color || '#6366f1' }}
      >
        <AgentIcon iconName={agent?.icon || 'Bot'} size={14} />
      </div>
      <div className="max-w-[80%]">
        {agent && <span className="text-xs font-medium block mb-1" style={{ color: agent.color }}>{agent.name}</span>}
        <div className="bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-gray-100">
          <span className="whitespace-pre-wrap">{content}</span>
          <span className="streaming-cursor" />
        </div>
      </div>
    </div>
  );
}

export function ChatInterface() {
  const [searchParams] = useSearchParams();
  const forceAgentId = searchParams.get('agent');

  const {
    messages, activeSessionId, streamingContent, isStreaming, streamingAgentId,
    activeToolCall, createSession, addMessage, setActiveSession,
  } = useChatStore();
  const { activeAgentId, setActiveAgent, agents } = useAgentStore();

  const sessionId = activeSessionId || (() => { const id = createSession(); return id; })();
  const { sendMessage } = useSocket(sessionId);

  const [input, setInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [agentOverride, setAgentOverride] = useState(forceAgentId || null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const currentMessages = messages[sessionId] || [];

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [currentMessages, streamingContent]);

  useEffect(() => {
    if (forceAgentId) { setAgentOverride(forceAgentId); setActiveAgent(forceAgentId); }
  }, [forceAgentId]);

  const handleSend = useCallback(async () => {
    if (!input.trim() || isStreaming) return;
    const msg = input.trim();
    setInput('');
    addMessage(sessionId, { role: 'user', content: msg });
    sendMessage(msg, agentOverride);
  }, [input, isStreaming, sessionId, agentOverride, sendMessage, addMessage]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await agentAPI.uploadFile(file);
      toast.success(result.message);
      addMessage(sessionId, { role: 'user', content: `I uploaded: ${file.name}` });
      sendMessage(`I uploaded a document called "${file.name}". Please acknowledge it and let me know you can analyze it.`, 'document-agent');
    } catch (err) {
      toast.error('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Agent override bar */}
      {agentOverride && (
        <div className="flex items-center gap-2 px-4 py-2 bg-indigo-900/30 border-b border-indigo-700/30 text-xs text-indigo-300">
          <span>Locked to agent:</span>
          <span className="font-semibold">{agents.find(a => a.id === agentOverride)?.name || agentOverride}</span>
          <button onClick={() => setAgentOverride(null)} className="ml-auto text-indigo-400 hover:text-white">
            <X size={12} />
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-4">
        {currentMessages.length === 0 && !isStreaming && (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 flex items-center justify-center mb-4">
              <Bot size={32} className="text-indigo-400" />
            </div>
            <h2 className="text-xl font-bold text-white mb-2">AgentOS</h2>
            <p className="text-gray-400 text-sm max-w-md">
              18 specialized AI agents at your service. Ask anything — weather, code, news, finance, travel, and more.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2 max-w-md w-full">
              {['Weather in Tokyo', 'Bitcoin price', 'Top news today', 'Write a Python script'].map(ex => (
                <button
                  key={ex}
                  onClick={() => { setInput(ex); textareaRef.current?.focus(); }}
                  className="px-3 py-2 text-xs text-left bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-300 border border-gray-700 transition-colors"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {currentMessages.map(msg => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {activeToolCall && <ToolCallBadge toolCall={activeToolCall} />}

        {isStreaming && streamingContent && (
          <StreamingBubble content={streamingContent} agentId={streamingAgentId} />
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Agent selector */}
      <div className="px-4 pb-2 flex gap-2 overflow-x-auto scrollbar-hide">
        <button
          onClick={() => setAgentOverride(null)}
          className={clsx('flex-shrink-0 px-2 py-1 rounded-full text-xs border transition-colors',
            !agentOverride ? 'bg-indigo-600 border-indigo-500 text-white' : 'border-gray-700 text-gray-400 hover:text-white'
          )}
        >
          Auto
        </button>
        {agents.map(a => (
          <button
            key={a.id}
            onClick={() => setAgentOverride(a.id)}
            className={clsx('flex-shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-full text-xs border transition-colors',
              agentOverride === a.id ? 'text-white border-current' : 'border-gray-700 text-gray-400 hover:text-white'
            )}
            style={agentOverride === a.id ? { backgroundColor: a.color + '33', borderColor: a.color, color: a.color } : {}}
          >
            <AgentIcon iconName={a.icon} size={10} />
            {a.name}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="px-4 pb-4">
        <div className="flex items-end gap-2 bg-gray-800 border border-gray-700 rounded-2xl px-4 py-3 focus-within:border-indigo-500 transition-colors">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything... (Shift+Enter for new line)"
            disabled={isStreaming}
            rows={1}
            className="flex-1 bg-transparent text-white placeholder-gray-500 text-sm resize-none focus:outline-none max-h-40"
            style={{ scrollbarWidth: 'none' }}
          />
          <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.txt,.md,.docx" onChange={handleFileUpload} />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="text-gray-400 hover:text-white transition-colors flex-shrink-0"
            title="Upload document"
          >
            <Paperclip size={16} />
          </button>
          <button
            onClick={handleSend}
            disabled={!input.trim() || isStreaming}
            className={clsx(
              'flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center transition-all',
              input.trim() && !isStreaming
                ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                : 'bg-gray-700 text-gray-500 cursor-not-allowed'
            )}
          >
            <Send size={14} />
          </button>
        </div>
        <p className="text-xs text-gray-600 text-center mt-2">
          Powered by local + cloud AI providers (based on configured keys)
        </p>
      </div>
    </div>
  );
}
