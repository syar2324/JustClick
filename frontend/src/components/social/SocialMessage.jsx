import React, { useState, useRef, useEffect } from 'react';
import { clsx } from 'clsx';
import { Copy, Trash2, Reply, Download, Play, Pencil, Check, X, MoreHorizontal, Pin, Star, Clock } from 'lucide-react';
import { MessageReactions } from './MessageReactions.jsx';
import { socialActions } from '../../social/socialActions.js';
import { useSocialStore } from '../../store/useSocialStore.js';
import toast from 'react-hot-toast';

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}
function formatDuration(s) {
  if (!s) return '0:00';
  return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
}
function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

const COLORS = ['#6366f1','#8b5cf6','#ec4899','#f59e0b','#10b981','#3b82f6','#ef4444','#14b8a6'];
function avatarColor(u) {
  let h = 0;
  for (const c of (u || '')) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff;
  return COLORS[Math.abs(h) % COLORS.length];
}

// ── Markdown renderer — bold **x**, italic *x*, code `x`, strikethrough ~~x~~ ─
function renderMarkdown(text) {
  if (!text) return null;
  const regex = /(\*\*[\s\S]+?\*\*|~~[\s\S]+?~~|\*[\s\S]+?\*|`[\s\S]+?`)/g;
  const parts = [];
  let last = 0, key = 0, match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('**'))       parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith('~~'))  parts.push(<del key={key++}>{token.slice(2, -2)}</del>);
    else if (token.startsWith('`'))   parts.push(<code key={key++} className="bg-black/30 px-1 py-0.5 rounded text-xs font-mono">{token.slice(1, -1)}</code>);
    else if (token.startsWith('*'))   parts.push(<em key={key++}>{token.slice(1, -1)}</em>);
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// ── Content renderers ─────────────────────────────────────────────────────────
function ImageContent({ url, text }) {
  const [big, setBig] = useState(false);
  return (
    <div>
      <img src={url} alt="image" onClick={() => setBig(true)}
        className="max-w-[220px] max-h-[220px] rounded-xl object-cover cursor-zoom-in hover:opacity-90 transition-opacity" />
      {text && <p className="text-xs mt-1 opacity-80">{text}</p>}
      {big && (
        <div className="fixed inset-0 z-[300] bg-black/90 flex items-center justify-center cursor-zoom-out" onClick={() => setBig(false)}>
          <img src={url} alt="" className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}
function GifContent({ url, text }) {
  return <div><img src={url} alt="GIF" className="max-w-[220px] rounded-xl" />{text && <p className="text-xs mt-1 opacity-80">{text}</p>}</div>;
}
function VoiceContent({ url, duration }) {
  return (
    <div className="flex items-center gap-2 min-w-[180px]">
      <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0"><Play size={13} /></div>
      <audio src={url} controls className="h-7 flex-1 accent-indigo-400" style={{ minWidth: 130 }} />
      <span className="text-[11px] opacity-60 flex-shrink-0">{formatDuration(duration)}</span>
    </div>
  );
}
function FileContent({ url, fileInfo }) {
  const name = fileInfo?.name || 'file';
  const mime = fileInfo?.mimeType || '';
  if (mime.startsWith('video/')) return <video src={url} controls className="max-w-[220px] rounded-xl" />;
  return (
    <a href={url} download={name} className="flex items-center gap-3 bg-black/20 border border-white/10 rounded-xl px-3 py-2 hover:bg-black/30 transition-colors no-underline">
      <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0"><Download size={15} /></div>
      <div className="min-w-0">
        <p className="text-sm font-medium truncate max-w-[150px]">{name}</p>
        <p className="text-[11px] opacity-60">{formatSize(fileInfo?.size)}</p>
      </div>
    </a>
  );
}
function ReplyPreview({ replyTo, isOwn }) {
  return (
    <div className={clsx('mb-1.5 pl-2 pr-3 py-1 rounded-lg border-l-2 text-xs', isOwn ? 'bg-indigo-700/40 border-indigo-200' : 'bg-gray-700/60 border-gray-500')}>
      <p className="font-semibold opacity-80 mb-0.5">↩ {replyTo.username}</p>
      <p className="opacity-60 truncate">{replyTo.type === 'text' ? replyTo.text : `[${replyTo.type}]`}</p>
    </div>
  );
}

// ── Inline edit ───────────────────────────────────────────────────────────────
function InlineEdit({ message, activeRoomId, onDone }) {
  const [val, setVal] = useState(message.text || '');
  const taRef = useRef(null);
  useEffect(() => { taRef.current?.focus(); taRef.current?.setSelectionRange(val.length, val.length); }, []);
  const save = () => {
    const trimmed = val.trim();
    if (!trimmed || trimmed === message.text) { onDone(); return; }
    socialActions.editMessage(activeRoomId, message.id, trimmed);
    onDone();
  };
  return (
    <div className="flex flex-col gap-1.5 min-w-[200px]">
      <textarea ref={taRef} value={val} onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } if (e.key === 'Escape') onDone(); }}
        rows={2} className="w-full bg-white/10 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-400 resize-none" />
      <div className="flex items-center gap-1.5 justify-end">
        <span className="text-[10px] text-white/50">Enter to save · Esc to cancel</span>
        <button onClick={onDone} className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/30 flex items-center justify-center"><X size={10} /></button>
        <button onClick={save} className="w-6 h-6 rounded-full bg-indigo-500/60 hover:bg-indigo-500 flex items-center justify-center"><Check size={10} /></button>
      </div>
    </div>
  );
}

// ── Disappearing countdown ────────────────────────────────────────────────────
function DisappearBadge({ disappearsAt }) {
  const [left, setLeft] = useState(Math.max(0, disappearsAt - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, disappearsAt - Date.now())), 1000);
    return () => clearInterval(id);
  }, [disappearsAt]);
  const secs = Math.ceil(left / 1000);
  if (secs <= 0) return null;
  const label = secs >= 3600 ? `${Math.ceil(secs/3600)}h` : secs >= 60 ? `${Math.ceil(secs/60)}m` : `${secs}s`;
  return <span className="inline-flex items-center gap-0.5 text-[9px] opacity-50 ml-1"><Clock size={8}/>{label}</span>;
}

// ── Drop item ─────────────────────────────────────────────────────────────────
function DropItem({ icon, label, onClick, danger = false, active = false }) {
  return (
    <button onClick={onClick} className={clsx('w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors text-left',
      danger ? 'text-red-400 hover:bg-red-500/10 hover:text-red-300' : active ? 'text-yellow-400 hover:bg-yellow-500/10' : 'text-gray-300 hover:bg-gray-700/60 hover:text-white')}>
      {icon} {label}
    </button>
  );
}

// ── Action menu ───────────────────────────────────────────────────────────────
function ActionMenu({ message, isOwn, activeRoomId, onReply, onEdit }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const { starredMessages, pinnedMessages } = useSocialStore();
  const isStarred = !!starredMessages[message.id];
  const isPinned  = pinnedMessages[activeRoomId]?.id === message.id;

  useEffect(() => {
    if (!open) return;
    const fn = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [open]);

  const copy = () => { navigator.clipboard.writeText(message.text || `[${message.type}]`); toast.success('Copied!', { duration: 1200 }); setOpen(false); };
  const del  = () => { setOpen(false); if (confirm('Delete this message for everyone?')) socialActions.deleteMessage(activeRoomId, message.id); };
  const star = () => { socialActions.starMessage(message); toast.success(isStarred ? 'Unstarred' : 'Starred ⭐', { duration: 1200 }); setOpen(false); };
  const pin  = () => { socialActions.pinMessage(activeRoomId, message.id); toast.success(isPinned ? 'Unpinned' : 'Pinned 📌', { duration: 1200 }); setOpen(false); };

  return (
    <div ref={wrapRef} className="relative flex-shrink-0 self-center">
      <button onClick={() => setOpen(p => !p)}
        className={clsx('w-7 h-7 rounded-full flex items-center justify-center transition-all opacity-0 group-hover:opacity-100',
          open ? 'bg-gray-600 text-white opacity-100' : 'bg-gray-700/80 text-gray-400 hover:bg-gray-600 hover:text-white')}
        title="Message actions">
        <MoreHorizontal size={13} />
      </button>
      {open && (
        <div className={clsx('absolute top-full mt-1 z-[200] bg-gray-800 border border-gray-700 rounded-xl shadow-2xl py-1 min-w-[150px]', isOwn ? 'right-0' : 'left-0')}>
          <DropItem icon={<Reply size={12} />}  label="Reply"  onClick={() => { onReply(message); setOpen(false); }} />
          <DropItem icon={<Copy size={12} />}   label="Copy"   onClick={copy} />
          <DropItem icon={<Star size={12} />}   label={isStarred ? 'Unstar' : 'Star'} onClick={star} active={isStarred} />
          <DropItem icon={<Pin size={12} />}    label={isPinned ? 'Unpin' : 'Pin'}  onClick={pin}  active={isPinned} />
          {isOwn && message.type === 'text' && !message.editedAt && (
            <DropItem icon={<Pencil size={12} />} label="Edit" onClick={() => { onEdit(); setOpen(false); }} />
          )}
          {isOwn && <DropItem icon={<Trash2 size={12} />} label="Delete" onClick={del} danger />}
        </div>
      )}
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export function SocialMessage({ message, isOwn, activeRoomId, myUsername, onReply }) {
  const { type, text, url, fileInfo, duration, replyTo, reactions = {}, username, createdAt, editedAt, disappearsAt } = message;
  const [editing, setEditing] = useState(false);
  const { starredMessages } = useSocialStore();
  const isStarred = !!starredMessages[message.id];

  const handleReact = (emoji) => socialActions.reactToMessage(activeRoomId, message.id, emoji);

  const renderContent = () => {
    if (isOwn && editing && type === 'text') return <InlineEdit message={message} activeRoomId={activeRoomId} onDone={() => setEditing(false)} />;
    switch (type) {
      case 'image': return <ImageContent url={url} text={text} />;
      case 'gif':   return <GifContent url={url} text={text} />;
      case 'voice': return <VoiceContent url={url} duration={duration} />;
      case 'file':  return <FileContent url={url} fileInfo={fileInfo} />;
      default:      return <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{renderMarkdown(text || '')}</p>;
    }
  };

  const editedBadge = editedAt ? <span className="text-[9px] opacity-40 ml-1">(edited)</span> : null;
  const disappearBadge = disappearsAt ? <DisappearBadge disappearsAt={disappearsAt} /> : null;
  const starBadge = isStarred ? <span className="text-[9px] ml-1">⭐</span> : null;

  if (isOwn) {
    return (
      <div className="flex justify-end items-center gap-1.5 mb-3 group">
        {!editing && <ActionMenu message={message} isOwn activeRoomId={activeRoomId} onReply={onReply} onEdit={() => setEditing(true)} />}
        <div className="max-w-[70%]">
          {replyTo && <ReplyPreview replyTo={replyTo} isOwn />}
          <div className="bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 shadow">{renderContent()}</div>
          <MessageReactions reactions={reactions} myUsername={myUsername} onReact={handleReact} />
          <p className="text-right text-[10px] text-gray-600 mt-0.5">{formatTime(createdAt)}{editedBadge}{disappearBadge}{starBadge} ✓✓</p>
        </div>
      </div>
    );
  }

  const color = avatarColor(username);
  return (
    <div className="flex items-center gap-1.5 mb-3 group">
      <div className="w-7 h-7 rounded-full flex-shrink-0 self-end flex items-center justify-center text-white text-xs font-bold shadow" style={{ backgroundColor: color }}>
        {(username || '?').slice(0, 2).toUpperCase()}
      </div>
      <div className="max-w-[70%]">
        <p className="text-[10px] font-semibold mb-0.5" style={{ color }}>{username}</p>
        {replyTo && <ReplyPreview replyTo={replyTo} isOwn={false} />}
        <div className="bg-gray-800 text-gray-100 rounded-2xl rounded-tl-sm px-4 py-2.5 shadow">{renderContent()}</div>
        <MessageReactions reactions={reactions} myUsername={myUsername} onReact={handleReact} />
        <p className="text-[10px] text-gray-600 mt-0.5">{formatTime(createdAt)}{editedBadge}{disappearBadge}{starBadge}</p>
      </div>
      <ActionMenu message={message} isOwn={false} activeRoomId={activeRoomId} onReply={onReply} onEdit={() => {}} />
    </div>
  );
}
