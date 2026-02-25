import React, { useState } from 'react';
import { Sparkles, RefreshCw, ChevronRight, ChevronLeft, Brain, ChartBar, WandSparkles, Loader } from 'lucide-react';
import { useSocialStore } from '../../store/useSocialStore.js';
import { socialActions } from '../../social/socialActions.js';
import { clsx } from 'clsx';

const TONE_OPTIONS = ['Casual', 'Formal', 'Funny', 'Empathetic', 'Assertive', 'Flirty'];

// ── Tab: AI Reply Suggestions ─────────────────────────────────────────────────
function RepliesTab({ onSelectSuggestion, onRefresh }) {
  const { suggestions, isFetchingSuggestions } = useSocialStore();
  return (
    <>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {isFetchingSuggestions ? (
          <>
            {[1, 2, 3].map(i => <div key={i} className="animate-pulse bg-gray-800 rounded-xl h-12" />)}
            <p className="text-center text-gray-600 text-xs mt-2">Thinking…</p>
          </>
        ) : suggestions.length > 0 ? (
          suggestions.map((s, i) => (
            <button key={i} onClick={() => onSelectSuggestion(s)}
              className={clsx(
                'w-full text-left px-3 py-2.5 rounded-xl text-xs text-gray-300',
                'bg-gray-800/60 border border-gray-700/50',
                'hover:border-violet-500/50 hover:bg-violet-900/20 hover:text-white',
                'transition-all duration-150 leading-relaxed')}>
              <span className="text-violet-400 font-bold mr-1">{i + 1}.</span>
              {s}
            </button>
          ))
        ) : (
          <div className="text-center py-6">
            <Sparkles size={24} className="text-gray-700 mx-auto mb-2" />
            <p className="text-gray-600 text-xs">Send a message to get AI reply suggestions.</p>
          </div>
        )}
      </div>
      <div className="border-t border-gray-800 p-3 flex-shrink-0">
        <button onClick={onRefresh} disabled={isFetchingSuggestions}
          className={clsx('w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors',
            isFetchingSuggestions
              ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
              : 'bg-violet-600/20 border border-violet-500/30 text-violet-300 hover:bg-violet-600/30')}>
          <RefreshCw size={11} className={isFetchingSuggestions ? 'animate-spin' : ''} />
          {isFetchingSuggestions ? 'Generating…' : 'Refresh suggestions'}
        </button>
      </div>
    </>
  );
}

// ── Tab: Mood ─────────────────────────────────────────────────────────────────
function MoodTab() {
  const { activeRoomId, roomMoods, isFetchingMood } = useSocialStore();
  const mood = activeRoomId ? roomMoods[activeRoomId] : null;

  return (
    <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
      {isFetchingMood ? (
        <div className="flex flex-col items-center justify-center py-8 gap-2">
          <Loader size={20} className="text-pink-400 animate-spin" />
          <p className="text-gray-600 text-xs">Analysing mood…</p>
        </div>
      ) : mood ? (
        <div className="flex flex-col items-center py-5 gap-3">
          <div className="text-5xl">{mood.emoji}</div>
          <div className="text-center">
            <p className="text-white font-semibold text-sm">{mood.label}</p>
            <p className="text-gray-500 text-xs mt-1">Current room vibe</p>
          </div>
          <div className="w-full rounded-full h-1.5 bg-gray-800 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: '70%', backgroundColor: mood.color || '#6366f1' }} />
          </div>
        </div>
      ) : (
        <div className="text-center py-6">
          <Brain size={24} className="text-gray-700 mx-auto mb-2" />
          <p className="text-gray-600 text-xs">No mood data yet.</p>
          <p className="text-gray-700 text-[10px] mt-1">Send some messages first!</p>
        </div>
      )}
      <button
        onClick={() => activeRoomId && socialActions.requestMood(activeRoomId)}
        disabled={isFetchingMood}
        className={clsx('mt-auto w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors',
          isFetchingMood
            ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
            : 'bg-pink-600/20 border border-pink-500/30 text-pink-300 hover:bg-pink-600/30')}>
        <Brain size={11} className={isFetchingMood ? 'animate-pulse' : ''} />
        {isFetchingMood ? 'Analysing…' : 'Detect Mood'}
      </button>
    </div>
  );
}

// ── Tab: Summary ──────────────────────────────────────────────────────────────
function SummaryTab() {
  const { activeRoomId, summaryText, isFetchingSummary } = useSocialStore();

  return (
    <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
      {isFetchingSummary ? (
        <div className="space-y-2 animate-pulse pt-2">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-3 bg-gray-800 rounded" />)}
          <p className="text-center text-gray-600 text-xs mt-3">Summarising…</p>
        </div>
      ) : summaryText ? (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-3">
          <p className="text-gray-300 text-xs leading-relaxed whitespace-pre-wrap">{summaryText}</p>
        </div>
      ) : (
        <div className="text-center py-6">
          <ChartBar size={24} className="text-gray-700 mx-auto mb-2" />
          <p className="text-gray-600 text-xs">No summary yet.</p>
          <p className="text-gray-700 text-[10px] mt-1">Click below to generate one.</p>
        </div>
      )}
      <button
        onClick={() => activeRoomId && socialActions.requestSummary(activeRoomId)}
        disabled={isFetchingSummary}
        className={clsx('mt-auto w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors',
          isFetchingSummary
            ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
            : 'bg-cyan-600/20 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-600/30')}>
        <ChartBar size={11} className={isFetchingSummary ? 'animate-pulse' : ''} />
        {isFetchingSummary ? 'Summarising…' : 'Summarise Chat'}
      </button>
    </div>
  );
}

// ── Tab: Tone Rewrite ─────────────────────────────────────────────────────────
function ToneTab({ currentText, onApply }) {
  const [isRewriting, setIsRewriting] = useState(false);
  const [tone, setTone]               = useState(null);
  const [result, setResult]           = useState('');

  const handleRewrite = async (selectedTone) => {
    if (!currentText?.trim()) return;
    setIsRewriting(true);
    setTone(selectedTone);
    setResult('');
    try {
      const rewritten = await socialActions.rewriteTone(currentText.trim(), selectedTone);
      setResult(rewritten || currentText);
    } catch {
      setResult(currentText);
    } finally {
      setIsRewriting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
      {!currentText?.trim() ? (
        <div className="text-center py-6">
          <WandSparkles size={24} className="text-gray-700 mx-auto mb-2" />
          <p className="text-gray-600 text-xs">Type something in the chat box first, then pick a tone to rewrite it.</p>
        </div>
      ) : (
        <>
          <p className="text-gray-500 text-[10px] font-medium uppercase tracking-wider mb-1">Pick a tone:</p>
          <div className="grid grid-cols-2 gap-1.5">
            {TONE_OPTIONS.map(t => (
              <button key={t} onClick={() => handleRewrite(t)} disabled={isRewriting}
                className={clsx('py-2 rounded-lg text-xs font-medium transition-colors',
                  tone === t && isRewriting
                    ? 'bg-violet-600 text-white'
                    : tone === t && result
                    ? 'bg-violet-600/40 border border-violet-500 text-violet-200'
                    : 'bg-gray-800/60 border border-gray-700/50 text-gray-400 hover:text-white hover:border-violet-500/40')}>
                {t}
              </button>
            ))}
          </div>

          {isRewriting && (
            <div className="flex items-center gap-2 py-3 text-violet-400">
              <Loader size={12} className="animate-spin flex-shrink-0" />
              <span className="text-xs">Rewriting as {tone}…</span>
            </div>
          )}

          {result && !isRewriting && (
            <div className="mt-1 bg-gray-800/50 border border-violet-700/30 rounded-xl p-3">
              <p className="text-gray-300 text-xs leading-relaxed mb-2">{result}</p>
              <button onClick={() => onApply(result)}
                className="w-full bg-violet-600/30 hover:bg-violet-600/50 border border-violet-500/40 text-violet-200 text-xs font-medium py-1.5 rounded-lg transition-colors">
                Use this
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export function AISuggestionsPanel({ onSelectSuggestion, onRefresh, currentText, onApplyTone }) {
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab]             = useState('replies'); // 'replies' | 'mood' | 'summary' | 'tone'

  if (collapsed) {
    return (
      <div className="w-8 flex-shrink-0 flex flex-col items-center pt-4 border-l border-gray-800 bg-gray-950">
        <button onClick={() => setCollapsed(false)} className="text-gray-500 hover:text-indigo-400 transition-colors" title="Show AI Panel">
          <ChevronLeft size={16} />
        </button>
        <div className="mt-3 -rotate-90 text-gray-600 text-[10px] whitespace-nowrap tracking-widest">AI PANEL</div>
      </div>
    );
  }

  const tabs = [
    { id: 'replies', icon: <Sparkles size={11} />, label: 'Replies', color: 'violet' },
    { id: 'mood',    icon: <Brain size={11} />,    label: 'Mood',    color: 'pink'   },
    { id: 'summary', icon: <ChartBar size={11} />, label: 'Summary', color: 'cyan' },
    { id: 'tone',    icon: <WandSparkles size={11} />,    label: 'Tone',    color: 'violet' },
  ];

  const colorMap = {
    violet: { active: 'text-violet-300 border-b-2 border-violet-500', icon: 'text-violet-400' },
    pink:   { active: 'text-pink-300 border-b-2 border-pink-500',     icon: 'text-pink-400'   },
    cyan:   { active: 'text-cyan-300 border-b-2 border-cyan-500',     icon: 'text-cyan-400'   },
  };

  const activeColor = colorMap[tabs.find(t => t.id === tab)?.color || 'violet'];

  return (
    <div className="w-52 flex-shrink-0 flex flex-col border-l border-gray-800 bg-gray-950">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <Sparkles size={13} className={activeColor.icon} />
          <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider">AI Panel</span>
        </div>
        <button onClick={() => setCollapsed(true)} className="text-gray-600 hover:text-gray-400 transition-colors" title="Collapse">
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-gray-800 flex-shrink-0">
        {tabs.map(t => {
          const isActive = tab === t.id;
          const c = colorMap[t.color];
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              title={t.label}
              className={clsx('flex flex-col items-center gap-0.5 py-2 text-[9px] font-medium transition-colors',
                isActive ? c.active : 'text-gray-600 hover:text-gray-400')}>
              <span className={isActive ? c.icon : ''}>{t.icon}</span>
              <span className="truncate w-full text-center leading-none">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="flex flex-col flex-1 min-h-0">
        {tab === 'replies'  && <RepliesTab onSelectSuggestion={onSelectSuggestion} onRefresh={onRefresh} />}
        {tab === 'mood'     && <MoodTab />}
        {tab === 'summary'  && <SummaryTab />}
        {tab === 'tone'     && <ToneTab currentText={currentText} onApply={onApplyTone || onSelectSuggestion} />}
      </div>
    </div>
  );
}
