import React, { useEffect, useRef, useState } from 'react';
import {
  Send, ArrowLeft, Smile, Paperclip, Image, FileText, Video,
  X, Download, PanelLeft, PanelLeftClose, Search, Bell, BellOff,
  Pencil, Bold, Italic, Code, Strikethrough, WandSparkles, Clock,
  ChartBar, Pin,
} from 'lucide-react';
import { useSocialStore } from '../../store/useSocialStore.js';
import { socialActions } from '../../social/socialActions.js';
import { SocialMessage } from './SocialMessage.jsx';
import { EmojiPickerPopup } from './EmojiPickerPopup.jsx';
import { GifPicker } from './GifPicker.jsx';
import { VoiceRecorder } from './VoiceRecorder.jsx';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';

// ── Helpers ───────────────────────────────────────────────────────────────────
function fileToDataUrl(file) {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = (e) => res(e.target.result);
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

function exportChatAsTxt(room, roomId) {
  if (!room?.messages?.length) { toast('No messages to export.'); return; }
  const lines = room.messages.map((m) => {
    const time = new Date(m.createdAt).toLocaleString();
    const edited = m.editedAt ? ' (edited)' : '';
    const content =
      m.type === 'text'  ? (m.text || '') + edited :
      m.type === 'voice' ? `[Voice note — ${m.duration || 0}s]` :
      `[${m.type}${m.fileInfo?.name ? ' — ' + m.fileInfo.name : ''}]`;
    return `[${time}] ${m.username}: ${content}`;
  });
  const header = [
    `Chat Room: ${room.name} (#${roomId})`,
    `Participants: ${(room.participants || []).map(p => p.username).join(', ')}`,
    `Exported: ${new Date().toLocaleString()}`,
    '─'.repeat(60), '',
  ].join('\n');
  const blob = new Blob([header + lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `chat-${roomId}-${Date.now()}.txt`;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
  toast.success('Chat exported!');
}

// ── Constants ─────────────────────────────────────────────────────────────────
const DISAPPEAR_OPTIONS = [
  { label: 'Off',  value: 0 },
  { label: '10s',  value: 10000 },
  { label: '1min', value: 60000 },
  { label: '1hr',  value: 3600000 },
  { label: '24hr', value: 86400000 },
];
const TONE_OPTIONS = ['Casual', 'Formal', 'Funny', 'Empathetic', 'Assertive', 'Flirty'];

// ── Rename modal ──────────────────────────────────────────────────────────────
function RenameModal({ roomId, currentName, onClose }) {
  const [val, setVal] = useState(currentName || '');
  const save = () => {
    const trimmed = val.trim();
    if (!trimmed || trimmed === currentName) { onClose(); return; }
    socialActions.renameRoom(roomId, trimmed);
    toast.success('Room renamed!');
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-bold text-base">Rename Room</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={16} /></button>
        </div>
        <input
          autoFocus value={val} onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') onClose(); }}
          placeholder="New room name…"
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors mb-4"
        />
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg py-2.5 text-sm transition-colors">Cancel</button>
          <button onClick={save} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg py-2.5 text-sm transition-colors">Rename</button>
        </div>
      </div>
    </div>
  );
}

// ── Summary modal ─────────────────────────────────────────────────────────────
function SummaryModal({ activeRoomId, onClose }) {
  const { summaryText, isFetchingSummary } = useSocialStore();
  useEffect(() => { socialActions.requestSummary(activeRoomId); }, [activeRoomId]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-bold text-base flex items-center gap-2">
            <ChartBar size={16} className="text-cyan-400" /> AI Chat Summary
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={16} /></button>
        </div>
        {isFetchingSummary ? (
          <div className="space-y-2 animate-pulse">
            {[1,2,3].map(i => <div key={i} className="h-4 bg-gray-800 rounded" />)}
            <p className="text-center text-gray-600 text-xs mt-3">Generating summary…</p>
          </div>
        ) : summaryText ? (
          <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">{summaryText}</p>
        ) : (
          <p className="text-gray-600 text-sm text-center py-4">No summary available yet.</p>
        )}
        <button onClick={onClose} className="mt-5 w-full bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg py-2.5 text-sm transition-colors">Close</button>
      </div>
    </div>
  );
}

// ── Icebreakers (shown in empty room) ─────────────────────────────────────────
function IcebreakersPanel({ activeRoomId, onSelect }) {
  const { icebreakers, isFetchingIcebreakers } = useSocialStore();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!loaded) { socialActions.requestIcebreakers(); setLoaded(true); }
  }, []);
  if (isFetchingIcebreakers) return <p className="text-gray-700 text-xs animate-pulse mt-2">✨ Getting conversation starters…</p>;
  if (!icebreakers.length) return null;
  return (
    <div className="max-w-xs mx-auto mt-2">
      <p className="text-gray-600 text-xs mb-3">✨ Try a conversation starter:</p>
      <div className="flex flex-col gap-2">
        {icebreakers.map((q, i) => (
          <button key={i} onClick={() => onSelect(q)}
            className="text-left px-3 py-2 rounded-xl bg-gray-800/60 border border-gray-700/50 text-gray-400 hover:text-white hover:border-indigo-500/40 text-xs transition-colors">
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export function ChatRoom({ onBack, showLeft = true, onToggleLeft }) {
  const {
    activeRoomId, rooms, myUsername, typingUsers,
    inlineCompletion, setInlineCompletion,
    pinnedMessages, roomMoods, dndMode, setDndMode,
    searchQuery, setSearchQuery,
  } = useSocialStore();

  const room      = activeRoomId ? rooms[activeRoomId] : null;
  const pinnedMsg = activeRoomId ? pinnedMessages[activeRoomId] : null;
  const mood      = activeRoomId ? roomMoods[activeRoomId] : null;

  // ── State ─────────────────────────────────────────────────────────────────
  const [text, setText]               = useState('');
  const [replyTo, setReplyTo]         = useState(null);
  const [showEmoji, setShowEmoji]     = useState(false);
  const [showGif, setShowGif]         = useState(false);
  const [showAttach, setShowAttach]   = useState(false);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [isTypingEmitted, setIsTypingEmitted] = useState(false);
  const [showSearch, setShowSearch]   = useState(false);
  const [disappearTtl, setDisappearTtl] = useState(0);
  const [showDisappear, setShowDisappear] = useState(false);
  const [showTone, setShowTone]       = useState(false);
  const [isRewriting, setIsRewriting] = useState(false);
  const [showRename, setShowRename]   = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  const messagesEndRef  = useRef(null);
  const fileInputRef    = useRef(null);
  const typingTimerRef  = useRef(null);
  const completionTimer = useRef(null);
  const textareaRef     = useRef(null);

  // ── Auto-scroll ────────────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room?.messages?.length]);

  // Clear state when switching rooms
  useEffect(() => {
    setInlineCompletion(null);
    setShowSearch(false);
    setSearchQuery('');
  }, [activeRoomId]);

  // ── Send helpers ───────────────────────────────────────────────────────────
  const stopTyping = () => {
    clearTimeout(typingTimerRef.current);
    if (isTypingEmitted) {
      socialActions.sendTyping(activeRoomId, false);
      setIsTypingEmitted(false);
    }
  };

  const sendContent = (content) => {
    if (!activeRoomId) return;
    socialActions.sendMessage(activeRoomId, {
      ...content,
      replyTo: replyTo ? { id: replyTo.id, username: replyTo.username, text: replyTo.text, type: replyTo.type } : null,
      ...(disappearTtl > 0 ? { ttlMs: disappearTtl } : {}),
    });
    setReplyTo(null);
    setMediaPreview(null);
    setInlineCompletion(null);
    stopTyping();
  };

  const handleSendText = () => {
    const t = text.trim();
    if (!t) return;
    sendContent({ type: 'text', text: t });
    setText('');
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Tab' && inlineCompletion) {
      e.preventDefault();
      setText(inlineCompletion);
      setInlineCompletion(null);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendText(); }
  };

  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);
    setInlineCompletion(null);
    if (!activeRoomId) return;
    if (val && !isTypingEmitted) {
      socialActions.sendTyping(activeRoomId, true);
      setIsTypingEmitted(true);
    }
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socialActions.sendTyping(activeRoomId, false);
      setIsTypingEmitted(false);
    }, 2000);
    if (!val) stopTyping();
    clearTimeout(completionTimer.current);
    if (val.trim().length >= 3) {
      completionTimer.current = setTimeout(() => {
        socialActions.requestCompletion(activeRoomId, val.trim());
      }, 700);
    }
  };

  // ── Markdown toolbar ───────────────────────────────────────────────────────
  const wrapSelection = (before, after = before) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end   = ta.selectionEnd;
    const selected = text.slice(start, end) || 'text';
    const newText  = text.slice(0, start) + before + selected + after + text.slice(end);
    setText(newText);
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  };

  // ── Tone rewrite ───────────────────────────────────────────────────────────
  const handleToneRewrite = async (tone) => {
    const t = text.trim();
    if (!t) { toast('Type something first!'); return; }
    setIsRewriting(true);
    setShowTone(false);
    try {
      const rewritten = await socialActions.rewriteTone(t, tone);
      if (rewritten) setText(rewritten);
      toast.success(`Tone: ${tone}`);
    } catch {
      toast.error('Tone rewrite failed');
    } finally {
      setIsRewriting(false);
    }
  };

  // ── Emoji / GIF ───────────────────────────────────────────────────────────
  const handleEmojiSelect = (data) => { setText(t => t + data.emoji); textareaRef.current?.focus(); };
  const handleGifSelect   = (url)  => sendContent({ type: 'gif', url });

  // ── File / Attachment ─────────────────────────────────────────────────────
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setShowAttach(false);
    const MAX = 8 * 1024 * 1024;
    if (file.size > MAX) { alert('File too large (max 8 MB)'); return; }
    const url  = await fileToDataUrl(file);
    const mime = file.type;
    const fileInfo = { name: file.name, size: file.size, mimeType: mime };
    if (mime.startsWith('image/'))      setMediaPreview({ type: 'image', url, fileInfo });
    else if (mime.startsWith('video/')) setMediaPreview({ type: 'file', url, fileInfo });
    else                                sendContent({ type: 'file', url, fileInfo });
  };

  const openFilePicker = (accept) => { fileInputRef.current.accept = accept; fileInputRef.current.click(); };
  const handleSendMedia = () => {
    if (!mediaPreview) return;
    sendContent({ ...mediaPreview, text: text.trim() || null });
    setText(''); setMediaPreview(null);
  };

  const handleVoiceSend = (content) => sendContent(content);

  // ── Message filter (search) ────────────────────────────────────────────────
  const displayMessages = searchQuery.trim()
    ? (room?.messages || []).filter(m => m.type === 'text' && m.text?.toLowerCase().includes(searchQuery.toLowerCase()))
    : (room?.messages || []);

  // ── No room selected ──────────────────────────────────────────────────────
  if (!room) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-950 text-gray-600">
        <div className="text-center">
          <div className="text-5xl mb-3">💬</div>
          <p className="text-sm">Select a conversation or start a new one</p>
        </div>
      </div>
    );
  }

  const onlinePartners = (room.participants || []).filter(p => p.online && p.username !== myUsername);
  const typingList     = [...(typingUsers[activeRoomId] || new Set())];
  const canSend        = text.trim() || mediaPreview;
  const activeTtl      = DISAPPEAR_OPTIONS.find(o => o.value === disappearTtl);

  return (
    <div className="flex flex-1 min-w-0 h-full overflow-hidden">
      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />

      {/* Modals */}
      {showRename  && <RenameModal roomId={activeRoomId} currentName={room.name} onClose={() => setShowRename(false)} />}
      {showSummary && <SummaryModal activeRoomId={activeRoomId} onClose={() => setShowSummary(false)} />}

      {/* Main chat column */}
      <div className="flex flex-col flex-1 min-w-0 h-full">

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-800 bg-gray-900 flex-shrink-0">
          {onToggleLeft && (
            <button onClick={onToggleLeft} title={showLeft ? 'Hide conversations' : 'Show conversations'}
              className="w-8 h-8 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 flex items-center justify-center transition-colors flex-shrink-0">
              {showLeft ? <PanelLeftClose size={15} /> : <PanelLeft size={15} />}
            </button>
          )}
          <button onClick={onBack} className="lg:hidden text-gray-400 hover:text-white">
            <ArrowLeft size={18} />
          </button>
          <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
            {(room.name || '#')[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-white font-semibold text-sm truncate">{room.name}</p>
              <button onClick={() => setShowRename(true)} title="Rename room"
                className="text-gray-600 hover:text-gray-300 transition-colors flex-shrink-0">
                <Pencil size={11} />
              </button>
              {mood && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: (mood.color || '#6366f1') + '22', color: mood.color || '#a78bfa', border: `1px solid ${(mood.color || '#6366f1')}44` }}>
                  {mood.emoji} {mood.label}
                </span>
              )}
            </div>
            <p className="text-xs">
              {onlinePartners.length > 0
                ? <span className="text-green-400">{onlinePartners.map(p => p.username).join(', ')} online</span>
                : <span className="text-gray-600">Waiting for others to join…</span>}
            </p>
          </div>
          <span className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-400 font-mono flex-shrink-0">
            #{activeRoomId}
          </span>
          {/* Summary */}
          <button onClick={() => setShowSummary(true)} title="AI Chat Summary"
            className="w-8 h-8 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-cyan-400 hover:border-cyan-700 flex items-center justify-center transition-colors flex-shrink-0">
            <ChartBar size={14} />
          </button>
          {/* Search */}
          <button onClick={() => { setShowSearch(p => !p); if (showSearch) setSearchQuery(''); }} title="Search messages"
            className={clsx('w-8 h-8 rounded-lg border flex items-center justify-center transition-colors flex-shrink-0',
              showSearch ? 'bg-indigo-600/20 border-indigo-600 text-indigo-400' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white')}>
            <Search size={14} />
          </button>
          {/* DND */}
          <button onClick={() => { setDndMode(!dndMode); toast(dndMode ? 'Notifications on' : 'Do Not Disturb on', { icon: dndMode ? '🔔' : '🔕', duration: 1500 }); }}
            title={dndMode ? 'Turn off DND' : 'Do Not Disturb'}
            className={clsx('w-8 h-8 rounded-lg border flex items-center justify-center transition-colors flex-shrink-0',
              dndMode ? 'bg-orange-500/20 border-orange-600 text-orange-400' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white')}>
            {dndMode ? <BellOff size={14} /> : <Bell size={14} />}
          </button>
          {/* Export */}
          <button onClick={() => exportChatAsTxt(room, activeRoomId)} title="Export chat as .txt"
            className="w-8 h-8 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 flex items-center justify-center transition-colors flex-shrink-0">
            <Download size={14} />
          </button>
        </div>

        {/* ── Search bar ─────────────────────────────────────────────────── */}
        {showSearch && (
          <div className="flex items-center gap-2 px-4 py-2 bg-gray-900 border-b border-gray-800 flex-shrink-0">
            <Search size={13} className="text-gray-500 flex-shrink-0" />
            <input autoFocus value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search messages…"
              className="flex-1 bg-transparent text-sm text-white placeholder-gray-600 focus:outline-none" />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-gray-500 hover:text-white flex-shrink-0">
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {/* ── Pinned message banner ─────────────────────────────────────── */}
        {pinnedMsg && !searchQuery && (
          <div className="flex items-center gap-2 px-4 py-1.5 bg-indigo-950/50 border-b border-indigo-900/40 flex-shrink-0">
            <Pin size={11} className="text-indigo-400 flex-shrink-0" />
            <p className="flex-1 text-[11px] text-indigo-300 truncate">
              <span className="font-semibold">{pinnedMsg.username}:</span>{' '}
              {pinnedMsg.type === 'text' ? pinnedMsg.text : `[${pinnedMsg.type}]`}
            </p>
            <button onClick={() => socialActions.pinMessage(activeRoomId, pinnedMsg.id)} title="Unpin"
              className="text-indigo-500 hover:text-indigo-300 flex-shrink-0">
              <X size={11} />
            </button>
          </div>
        )}

        {/* ── Messages ───────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {!room.messages?.length ? (
            <div className="text-center py-8 text-gray-600">
              <p className="text-4xl mb-3">✨</p>
              <p className="text-sm mb-4">No messages yet. Say hello!</p>
              <IcebreakersPanel activeRoomId={activeRoomId} onSelect={(s) => { setText(s); textareaRef.current?.focus(); }} />
            </div>
          ) : searchQuery && displayMessages.length === 0 ? (
            <div className="text-center py-12 text-gray-600">
              <Search size={28} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">No messages match "{searchQuery}"</p>
            </div>
          ) : (
            displayMessages.map(msg => (
              <SocialMessage
                key={msg.id}
                message={msg}
                isOwn={msg.username === myUsername}
                activeRoomId={activeRoomId}
                myUsername={myUsername}
                onReply={setReplyTo}
              />
            ))
          )}

          {/* Typing indicator */}
          {typingList.length > 0 && (
            <div className="flex items-end gap-2 mb-3">
              <div className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center text-white text-xs flex-shrink-0">
                {typingList[0][0]?.toUpperCase()}
              </div>
              <div className="bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-2.5">
                <div className="flex gap-1 items-center h-4">
                  {[0, 150, 300].map(d => (
                    <span key={d} className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: `${d}ms` }} />
                  ))}
                </div>
              </div>
              <span className="text-gray-600 text-[10px]">{typingList[0]} is typing…</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* ── Input area ─────────────────────────────────────────────────── */}
        <div className="flex-shrink-0 bg-gray-900 border-t border-gray-800">

          {/* Reply preview */}
          {replyTo && (
            <div className="flex items-center gap-2 px-4 py-2 bg-gray-800/60 border-b border-gray-700">
              <div className="flex-1 min-w-0">
                <p className="text-[11px] text-indigo-400 font-semibold">↩ Replying to {replyTo.username}</p>
                <p className="text-xs text-gray-400 truncate">{replyTo.text || `[${replyTo.type}]`}</p>
              </div>
              <button onClick={() => setReplyTo(null)} className="text-gray-500 hover:text-white flex-shrink-0"><X size={14} /></button>
            </div>
          )}

          {/* Media preview */}
          {mediaPreview && (
            <div className="flex items-center gap-3 px-4 py-2 bg-gray-800/60 border-b border-gray-700">
              {mediaPreview.type === 'image' && (
                <img src={mediaPreview.url} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-300 truncate">{mediaPreview.fileInfo?.name}</p>
                <p className="text-[10px] text-gray-500">Ready to send</p>
              </div>
              <button onClick={() => setMediaPreview(null)} className="text-gray-500 hover:text-white flex-shrink-0"><X size={14} /></button>
            </div>
          )}

          {/* AI inline completion hint */}
          {inlineCompletion && !mediaPreview && (
            <div className="flex items-center gap-2 px-4 py-1.5 bg-indigo-950/40 border-b border-indigo-900/30">
              <span className="text-[11px] text-indigo-300/70 truncate flex-1 italic">✦ {inlineCompletion}</span>
              <span className="text-[10px] text-indigo-400/50 flex-shrink-0">Tab to accept</span>
              <button onClick={() => setInlineCompletion(null)} className="text-indigo-400/40 hover:text-indigo-300 flex-shrink-0"><X size={11} /></button>
            </div>
          )}

          {/* ── Markdown + AI toolbar ─────────────────────────────────────── */}
          <div className="flex items-center gap-1 px-3 pt-2 pb-0">
            <button onClick={() => wrapSelection('**')} title="Bold"
              className="w-7 h-7 rounded-lg bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-white flex items-center justify-center transition-colors">
              <Bold size={11} />
            </button>
            <button onClick={() => wrapSelection('*')} title="Italic"
              className="w-7 h-7 rounded-lg bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-white flex items-center justify-center transition-colors">
              <Italic size={11} />
            </button>
            <button onClick={() => wrapSelection('`')} title="Code"
              className="w-7 h-7 rounded-lg bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-white flex items-center justify-center transition-colors">
              <Code size={11} />
            </button>
            <button onClick={() => wrapSelection('~~')} title="Strikethrough"
              className="w-7 h-7 rounded-lg bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-white flex items-center justify-center transition-colors">
              <Strikethrough size={11} />
            </button>

            <div className="w-px h-4 bg-gray-700 mx-1" />

            {/* Tone rewrite */}
            <div className="relative">
              <button onClick={() => { setShowTone(p => !p); setShowDisappear(false); }} title="AI Tone Rewrite" disabled={isRewriting}
                className={clsx('w-7 h-7 rounded-lg flex items-center justify-center transition-colors',
                  isRewriting ? 'bg-violet-600 text-white' :
                  showTone ? 'bg-violet-600/30 text-violet-300 border border-violet-500/40' :
                  'bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-violet-400')}>
                <WandSparkles size={11} />
              </button>
              {showTone && (
                <div className="absolute bottom-full mb-1 left-0 z-50 bg-gray-800 border border-gray-700 rounded-xl shadow-xl py-1 min-w-[110px]">
                  {TONE_OPTIONS.map(tone => (
                    <button key={tone} onClick={() => handleToneRewrite(tone)}
                      className="w-full text-left px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-700 hover:text-white transition-colors">
                      {tone}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Disappearing message */}
            <div className="relative">
              <button onClick={() => { setShowDisappear(p => !p); setShowTone(false); }} title="Disappearing message timer"
                className={clsx('flex items-center gap-1 h-7 px-2 rounded-lg transition-colors text-[10px] font-medium',
                  disappearTtl > 0 ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40' :
                  showDisappear ? 'bg-gray-700 text-gray-300' :
                  'bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-orange-400')}>
                <Clock size={11} />
                {disappearTtl > 0 && <span>{activeTtl?.label}</span>}
              </button>
              {showDisappear && (
                <div className="absolute bottom-full mb-1 left-0 z-50 bg-gray-800 border border-gray-700 rounded-xl shadow-xl py-1 min-w-[90px]">
                  {DISAPPEAR_OPTIONS.map(opt => (
                    <button key={opt.value} onClick={() => { setDisappearTtl(opt.value); setShowDisappear(false); }}
                      className={clsx('w-full text-left px-3 py-1.5 text-xs transition-colors',
                        opt.value === disappearTtl ? 'text-orange-300 bg-orange-500/10' : 'text-gray-300 hover:bg-gray-700 hover:text-white')}>
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Main input row */}
          <div className="px-3 py-2.5">
            <div className="flex items-end gap-2">

              {/* Left toolbar */}
              <div className="flex items-center gap-1 flex-shrink-0 pb-0.5">
                {/* Attach */}
                <div className="relative">
                  <button onClick={() => { setShowAttach(p => !p); setShowEmoji(false); setShowGif(false); }}
                    className={clsx('w-9 h-9 rounded-xl flex items-center justify-center transition-colors',
                      showAttach ? 'bg-indigo-600 text-white' : 'bg-gray-800 border border-gray-700 text-gray-400 hover:text-white')}
                    title="Attach file">
                    <Paperclip size={16} />
                  </button>
                  {showAttach && (
                    <div className="absolute bottom-full mb-2 left-0 z-50 bg-gray-800 border border-gray-700 rounded-xl shadow-xl p-2 flex flex-col gap-1 min-w-[140px]">
                      <button onClick={() => { openFilePicker('image/*'); setShowAttach(false); }}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-gray-700 rounded-lg transition-colors">
                        <Image size={14} className="text-blue-400" /> Photo
                      </button>
                      <button onClick={() => { openFilePicker('video/*'); setShowAttach(false); }}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-gray-700 rounded-lg transition-colors">
                        <Video size={14} className="text-purple-400" /> Video
                      </button>
                      <button onClick={() => { openFilePicker('*/*'); setShowAttach(false); }}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-gray-700 rounded-lg transition-colors">
                        <FileText size={14} className="text-green-400" /> Document
                      </button>
                    </div>
                  )}
                </div>

                {/* Emoji */}
                <div className="relative">
                  <button onClick={() => { setShowEmoji(p => !p); setShowGif(false); setShowAttach(false); }}
                    className={clsx('w-9 h-9 rounded-xl flex items-center justify-center transition-colors',
                      showEmoji ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40' : 'bg-gray-800 border border-gray-700 text-gray-400 hover:text-yellow-400')}
                    title="Emoji">
                    <Smile size={16} />
                  </button>
                  {showEmoji && (
                    <EmojiPickerPopup onSelect={handleEmojiSelect} onClose={() => setShowEmoji(false)} position="top" />
                  )}
                </div>

                {/* GIF */}
                <div className="relative">
                  <button onClick={() => { setShowGif(p => !p); setShowEmoji(false); setShowAttach(false); }}
                    className={clsx('w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold transition-colors border',
                      showGif ? 'bg-green-500/20 text-green-400 border-green-500/40' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-green-400')}
                    title="GIF">
                    GIF
                  </button>
                  {showGif && <GifPicker onSelect={handleGifSelect} onClose={() => setShowGif(false)} />}
                </div>

                <VoiceRecorder onSend={handleVoiceSend} onCancel={() => {}} />
              </div>

              {/* Text input */}
              <textarea
                ref={textareaRef}
                value={text}
                onChange={handleTextChange}
                onKeyDown={handleKeyDown}
                placeholder={mediaPreview ? 'Add a caption… (optional)' : 'Type a message… (Enter to send)'}
                rows={1}
                className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors resize-none max-h-28 overflow-y-auto"
                style={{ minHeight: '40px' }}
              />

              {/* Send */}
              <button
                onClick={mediaPreview ? handleSendMedia : handleSendText}
                disabled={!canSend}
                className={clsx('w-10 h-10 rounded-xl flex items-center justify-center transition-colors flex-shrink-0',
                  canSend ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'bg-gray-800 text-gray-600 cursor-not-allowed')}>
                <Send size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
