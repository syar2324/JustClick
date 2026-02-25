import React, { useState } from 'react';
import { clsx } from 'clsx';
import { Send, Loader2 } from 'lucide-react';
import { useChatStore } from '../../store/useChatStore.js';
import { getSocket } from '../../hooks/useSocket.js';

export function InlineForm({ data }) {
  const [values, setValues] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const addMessage = useChatStore(s => s.addMessage);
  const activeSessionId = useChatStore(s => s.activeSessionId);

  if (!data?.fields?.length) return null;

  const handleChange = (name, value) => {
    setValues(v => ({ ...v, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    // Interpolate message template with form values
    let msg = data.messageTemplate || 'Search';
    for (const [key, val] of Object.entries(values)) {
      msg = msg.replace(new RegExp(`\\{${key}\\}`, 'g'), val || key);
    }
    // Remove any unfilled placeholders
    msg = msg.replace(/\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim();

    // Add user message bubble
    addMessage(activeSessionId, { role: 'user', content: msg });

    // Send to agent via socket
    const socket = getSocket();
    socket.emit('chat:start', {
      sessionId: activeSessionId,
      message: msg,
      agentId: data.agentId,
    });

    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="mt-3 flex items-center gap-2 text-xs text-indigo-400 bg-indigo-900/20 border border-indigo-800/30 rounded-xl px-4 py-3">
        <Loader2 size={12} className="animate-spin" />
        Searching...
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3"
    >
      {data.title && (
        <h3 className="text-sm font-semibold text-white">{data.title}</h3>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {data.fields.map(field => (
          <div key={field.name} className={clsx(field.type === 'range' && 'col-span-2')}>
            <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">
              {field.label}
              {field.required && <span className="text-red-400 ml-0.5">*</span>}
            </label>
            {field.type === 'select' ? (
              <select
                value={values[field.name] || ''}
                onChange={e => handleChange(field.name, e.target.value)}
                required={field.required}
                className="w-full bg-gray-700 text-white text-sm rounded-lg px-3 py-2 border border-gray-600 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
              >
                <option value="">Select...</option>
                {(field.options || []).map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            ) : field.type === 'range' ? (
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={field.min || 0}
                  max={field.max || 100}
                  step={field.step || 1}
                  value={values[field.name] || field.min || 0}
                  onChange={e => handleChange(field.name, e.target.value)}
                  className="flex-1"
                />
                <span className="text-sm text-white w-12 text-right">
                  {values[field.name] || field.min || 0}
                </span>
              </div>
            ) : (
              <input
                type={field.type || 'text'}
                placeholder={field.placeholder || ''}
                value={values[field.name] || ''}
                onChange={e => handleChange(field.name, e.target.value)}
                required={field.required}
                className="w-full bg-gray-700 text-white text-sm rounded-lg px-3 py-2 border border-gray-600 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 placeholder-gray-500"
              />
            )}
          </div>
        ))}
      </div>

      <button
        type="submit"
        className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium py-2.5 rounded-lg transition-all hover:shadow-lg hover:shadow-indigo-500/20 active:scale-98"
      >
        <Send size={13} />
        {data.submitLabel || 'Search'}
      </button>
    </form>
  );
}
