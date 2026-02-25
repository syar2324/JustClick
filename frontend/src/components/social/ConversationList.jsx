import React, { useState } from 'react';
import { Plus, Copy, Link, X, Users, LogIn, Star } from 'lucide-react';
import { useSocialStore } from '../../store/useSocialStore.js';
import { socialActions } from '../../social/socialActions.js';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';

function getInitials(name) {
  return (name || '?').slice(0, 2).toUpperCase();
}

// ── Invite / Create modal ─────────────────────────────────────────────────────
function InviteModal({ data, onClose }) {
  const copyLink = () => {
    navigator.clipboard.writeText(data.inviteUrl).then(() => {
      toast.success('Invite link copied!');
    });
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-bold text-base">Room Created! 🎉</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={16} /></button>
        </div>
        <p className="text-gray-400 text-sm mb-3">Share this link with a friend to invite them:</p>
        <div className="bg-gray-800 rounded-lg px-4 py-3 mb-3 text-center">
          <p className="text-gray-500 text-xs mb-1">Room Code</p>
          <p className="text-white font-mono text-2xl font-bold tracking-widest">{data.roomId}</p>
        </div>
        <div className="flex gap-2 mb-4">
          <input readOnly value={data.inviteUrl}
            className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono truncate focus:outline-none" />
          <button onClick={copyLink}
            className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg px-3 py-2 text-xs transition-colors flex items-center gap-1">
            <Copy size={12} /> Copy
          </button>
        </div>
        <button onClick={onClose}
          className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg py-2 text-sm transition-colors">
          Done
        </button>
      </div>
    </div>
  );
}

// ── Join modal ────────────────────────────────────────────────────────────────
function JoinModal({ onClose, onJoin }) {
  const [roomCode, setRoomCode] = useState('');
  const handleSubmit = (e) => {
    e.preventDefault();
    const code = roomCode.trim().toUpperCase();
    if (code.length < 4) { toast.error('Enter a valid room code'); return; }
    onJoin(code);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-bold text-base">Join a Room</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={16} /></button>
        </div>
        <p className="text-gray-400 text-sm mb-4">Enter the room code shared with you:</p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input type="text" value={roomCode} onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder="e.g. A3X9K2" maxLength={6} autoFocus
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white font-mono text-center text-xl tracking-widest placeholder-gray-600 focus:outline-none focus:border-indigo-500 transition-colors" />
          <button type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg py-3 transition-colors">
            Join Room
          </button>
        </form>
      </div>
    </div>
  );
}

// ── Starred messages tab ──────────────────────────────────────────────────────
function StarredTab({ myUsername }) {
  const { starredMessages } = useSocialStore();
  const starred = Object.values(starredMessages);

  if (!starred.length) {
    return (
      <div className="text-center py-10 px-4">
        <div className="text-3xl mb-2">⭐</div>
        <p className="text-gray-600 text-xs">No starred messages yet.</p>
        <p className="text-gray-700 text-xs mt-1">Star any message to bookmark it here.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto py-2">
      {starred.map((msg) => (
        <div key={msg.id} className="px-4 py-3 border-b border-gray-800/60 hover:bg-gray-800/30 transition-colors">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-indigo-400">{msg.username}</span>
            <button
              onClick={() => socialActions.starMessage(msg)}
              title="Unstar"
              className="text-yellow-400 hover:text-gray-500 transition-colors">
              <Star size={11} />
            </button>
          </div>
          <p className="text-gray-300 text-xs leading-relaxed truncate">
            {msg.type === 'text' ? (msg.text || '') : `[${msg.type}]`}
          </p>
          {msg.createdAt && (
            <p className="text-gray-700 text-[10px] mt-1">
              {new Date(msg.createdAt).toLocaleString()}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export function ConversationList({ myUsername }) {
  const { rooms, activeRoomId, setActiveRoom } = useSocialStore();
  const [inviteData, setInviteData] = useState(null);
  const [showJoin, setShowJoin]     = useState(false);
  const [tab, setTab]               = useState('chats'); // 'chats' | 'starred'

  const handleCreateRoom = async () => {
    const data = await socialActions.createRoom(myUsername);
    if (data) setInviteData(data);
  };

  const roomList = Object.values(rooms).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return (
    <>
      <div className="w-72 flex-shrink-0 flex flex-col border-r border-gray-800 bg-gray-900">
        {/* Header */}
        <div className="px-4 py-4 border-b border-gray-800">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-indigo-400" />
              <h2 className="text-white font-bold text-base">EchoSphere</h2>
            </div>
            <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold">
              {getInitials(myUsername)}
            </div>
          </div>
          <p className="text-gray-500 text-xs mb-3">
            Logged in as <span className="text-indigo-400 font-medium">{myUsername}</span>
          </p>

          {/* Action buttons */}
          <div className="flex gap-2">
            <button onClick={handleCreateRoom}
              className="flex-1 flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg py-2 transition-colors">
              <Plus size={12} /> New Chat
            </button>
            <button onClick={() => setShowJoin(true)}
              className="flex-1 flex items-center justify-center gap-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium rounded-lg py-2 border border-gray-700 transition-colors">
              <LogIn size={12} /> Join Room
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-800 flex-shrink-0">
          <button
            onClick={() => setTab('chats')}
            className={clsx('flex-1 py-2 text-xs font-medium transition-colors',
              tab === 'chats' ? 'text-white border-b-2 border-indigo-500' : 'text-gray-500 hover:text-gray-300')}>
            💬 Chats
          </button>
          <button
            onClick={() => setTab('starred')}
            className={clsx('flex-1 py-2 text-xs font-medium transition-colors',
              tab === 'starred' ? 'text-yellow-400 border-b-2 border-yellow-500' : 'text-gray-500 hover:text-gray-300')}>
            ⭐ Starred
          </button>
        </div>

        {/* Content */}
        {tab === 'starred' ? (
          <StarredTab myUsername={myUsername} />
        ) : (
          <div className="flex-1 overflow-y-auto py-2">
            {roomList.length === 0 ? (
              <div className="text-center py-10 px-4">
                <div className="text-3xl mb-2">💬</div>
                <p className="text-gray-600 text-xs">No conversations yet.</p>
                <p className="text-gray-700 text-xs mt-1">Start a new chat or join a room.</p>
              </div>
            ) : (
              roomList.map((room) => {
                const isActive    = room.id === activeRoomId;
                const onlineCount = (room.participants || []).filter(p => p.online).length;
                const lastMsg     = room.messages?.[room.messages.length - 1];
                return (
                  <button key={room.id} onClick={() => setActiveRoom(room.id)}
                    className={clsx('w-full flex items-center gap-3 px-4 py-3 text-left transition-colors',
                      isActive ? 'bg-indigo-600/20 border-r-2 border-indigo-500' : 'hover:bg-gray-800/60')}>
                    <div className="relative flex-shrink-0">
                      <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center text-white font-bold text-sm">
                        {(room.name || '#')[0].toUpperCase()}
                      </div>
                      {onlineCount > 1 && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-gray-900" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className={clsx('text-sm font-medium truncate', isActive ? 'text-white' : 'text-gray-200')}>
                          {room.name}
                        </span>
                        {room.unread > 0 && (
                          <span className="ml-2 bg-indigo-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center flex-shrink-0">
                            {room.unread > 9 ? '9+' : room.unread}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-500 text-xs truncate mt-0.5">
                        {lastMsg
                          ? `${lastMsg.username === myUsername ? 'You' : lastMsg.username}: ${lastMsg.type === 'text' ? lastMsg.text : `[${lastMsg.type}]`}`
                          : `Code: ${room.id}`}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* Footer hint */}
        <div className="px-4 py-3 border-t border-gray-800 flex-shrink-0">
          <p className="text-gray-700 text-[10px] text-center">
            <Link size={9} className="inline mr-1" />
            Share a room code to invite friends
          </p>
        </div>
      </div>

      {inviteData && <InviteModal data={inviteData} onClose={() => setInviteData(null)} />}
      {showJoin   && <JoinModal onClose={() => setShowJoin(false)} onJoin={(code) => socialActions.joinRoom(code, myUsername)} />}
    </>
  );
}
