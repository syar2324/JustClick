import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { AgentIcon } from '../shared/AgentIcon.jsx';
import { useAgentStore } from '../../store/useAgentStore.js';
import { User, Copy, Check } from 'lucide-react';
import { clsx } from 'clsx';
import { useState } from 'react';
import { UIRenderer } from '../ui/UIRenderer.jsx';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={copy} className="absolute top-2 right-2 text-gray-400 hover:text-white transition-colors">
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

export function MessageBubble({ message }) {
  const { getAgent } = useAgentStore();
  const isUser = message.role === 'user';
  const agent = !isUser && message.agentId ? getAgent(message.agentId) : null;

  return (
    <div className={clsx('flex gap-3 px-4 py-3', isUser ? 'justify-end' : 'justify-start')}>
      {!isUser && (
        <div
          className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center mt-0.5"
          style={{ backgroundColor: (agent?.color || '#6366f1') + '33', color: agent?.color || '#6366f1' }}
        >
          <AgentIcon iconName={agent?.icon || 'Bot'} size={14} />
        </div>
      )}

      <div className={clsx('max-w-[80%] flex flex-col gap-1', isUser ? 'items-end' : 'items-start')}>
        {!isUser && agent && (
          <span className="text-xs font-medium" style={{ color: agent.color }}>{agent.name}</span>
        )}

        <div className={clsx(
          'rounded-2xl px-4 py-3 text-sm leading-relaxed',
          isUser
            ? 'bg-indigo-600 text-white rounded-tr-sm'
            : 'bg-gray-800 text-gray-100 rounded-tl-sm'
        )}>
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code({ node, inline, className, children, ...props }) {
                  const match = /language-(\w+)/.exec(className || '');
                  return !inline && match ? (
                    <div className="relative mt-2 rounded-lg overflow-hidden">
                      <SyntaxHighlighter style={oneDark} language={match[1]} PreTag="div" {...props}>
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                      <CopyButton text={String(children)} />
                    </div>
                  ) : (
                    <code className="bg-gray-700 px-1.5 py-0.5 rounded text-xs font-mono text-indigo-300" {...props}>{children}</code>
                  );
                },
                table: ({ children }) => <div className="overflow-x-auto"><table className="min-w-full border-collapse my-2 text-xs">{children}</table></div>,
                th: ({ children }) => <th className="border border-gray-600 px-3 py-1.5 bg-gray-700 text-left font-semibold">{children}</th>,
                td: ({ children }) => <td className="border border-gray-700 px-3 py-1.5">{children}</td>,
                a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">{children}</a>,
                img: ({ src, alt }) => <img src={src} alt={alt} className="max-w-full rounded-lg my-2" />,
                blockquote: ({ children }) => <blockquote className="border-l-4 border-indigo-500 pl-3 italic text-gray-400 my-2">{children}</blockquote>,
              }}
            >
              {message.content}
            </ReactMarkdown>
          )}
        </div>

        {/* Rich interactive UI rendered below the text bubble */}
        {!isUser && message.uiPayload && (
          <UIRenderer payload={message.uiPayload} />
        )}

        <span className="text-xs text-gray-600">
          {new Date(message.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {isUser && (
        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-indigo-700 flex items-center justify-center mt-0.5">
          <User size={14} className="text-white" />
        </div>
      )}
    </div>
  );
}
