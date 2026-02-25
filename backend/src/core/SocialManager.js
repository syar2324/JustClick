import { nanoid } from 'nanoid';
import { config } from '../config/index.js';

class SocialManager {
  constructor() {
    this.rooms = new Map();
    this.socketUsers = new Map();
    this.moodCache = new Map();
    this._disappearTimers = new Map();
  }

  // ── Room management ──────────────────────────────────────────────────────
  createRoom(username) {
    const id = nanoid(6).toUpperCase();
    this.rooms.set(id, { id, name: `${username}'s Room`, messages: [], participants: [], createdAt: Date.now(), pinnedMessageId: null });
    return id;
  }

  getRoom(roomId) { return this.rooms.get(roomId) || null; }

  getRoomInfo(roomId) {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const pinnedMsg = room.pinnedMessageId
      ? room.messages.find(m => m.id === room.pinnedMessageId) || null : null;
    return {
      id: room.id, name: room.name,
      participants: room.participants.map(p => ({ username: p.username, online: p.online })),
      messageCount: room.messages.length, createdAt: room.createdAt,
      recentMessages: room.messages.slice(-50),
      pinnedMessageId: room.pinnedMessageId, pinnedMessage: pinnedMsg,
    };
  }

  renameRoom(roomId, newName) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.name = (newName || '').trim().slice(0, 40) || room.name;
    return { roomId, name: room.name };
  }

  // ── User management ──────────────────────────────────────────────────────
  setUser(socketId, username) {
    const existing = this.socketUsers.get(socketId);
    this.socketUsers.set(socketId, { username, roomId: existing?.roomId || null });
  }

  getUser(socketId) { return this.socketUsers.get(socketId) || null; }

  joinRoom(roomId, socketId, username) {
    const room = this.rooms.get(roomId);
    if (!room) return { success: false, error: `Room "${roomId}" not found.` };
    const user = this.socketUsers.get(socketId);
    if (user?.roomId && user.roomId !== roomId) this._removeFromRoom(user.roomId, socketId);
    const existing = room.participants.find(p => p.username === username);
    if (existing) { existing.socketId = socketId; existing.online = true; }
    else room.participants.push({ username, socketId, online: true });
    this.socketUsers.set(socketId, { username, roomId });
    return { success: true, room: this.getRoomInfo(roomId) };
  }

  leaveRoom(socketId) {
    const user = this.socketUsers.get(socketId);
    if (!user?.roomId) return null;
    const { roomId, username } = user;
    this._removeFromRoom(roomId, socketId);
    this.socketUsers.set(socketId, { username, roomId: null });
    return { roomId, username };
  }

  disconnect(socketId) {
    const user = this.socketUsers.get(socketId);
    if (!user) return null;
    const { roomId, username } = user;
    if (roomId) this._removeFromRoom(roomId, socketId);
    this.socketUsers.delete(socketId);
    return { roomId, username };
  }

  _removeFromRoom(roomId, socketId) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const p = room.participants.find(p => p.socketId === socketId);
    if (p) p.online = false;
  }

  // ── Messages ─────────────────────────────────────────────────────────────
  addMessage(roomId, username, content) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const msg = {
      id: nanoid(8), username,
      type: content.type || 'text', text: content.text || null,
      url: content.url || null, fileInfo: content.fileInfo || null,
      duration: content.duration || null, replyTo: content.replyTo || null,
      reactions: {}, createdAt: Date.now(), disappearsAt: content.disappearsAt || null,
    };
    room.messages.push(msg);
    if (room.messages.length > 200) room.messages.shift();
    return msg;
  }

  scheduleDisappearing(roomId, messageId, ttlMs, onDelete) {
    const key = `${roomId}:${messageId}`;
    if (this._disappearTimers.has(key)) clearTimeout(this._disappearTimers.get(key));
    const timer = setTimeout(() => {
      const room = this.rooms.get(roomId);
      if (!room) return;
      const idx = room.messages.findIndex(m => m.id === messageId);
      if (idx >= 0) {
        room.messages.splice(idx, 1);
        if (room.pinnedMessageId === messageId) room.pinnedMessageId = null;
        onDelete(roomId, messageId);
      }
      this._disappearTimers.delete(key);
    }, ttlMs);
    this._disappearTimers.set(key, timer);
  }

  // ── Pin ───────────────────────────────────────────────────────────────────
  pinMessage(roomId, messageId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (room.pinnedMessageId === messageId) {
      room.pinnedMessageId = null;
      return { roomId, pinnedMessageId: null, pinnedMessage: null };
    }
    const msg = room.messages.find(m => m.id === messageId);
    if (!msg) return null;
    room.pinnedMessageId = messageId;
    return { roomId, pinnedMessageId: messageId, pinnedMessage: msg };
  }

  // ── Reactions ─────────────────────────────────────────────────────────────
  addReaction(roomId, messageId, username, emoji) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const msg = room.messages.find(m => m.id === messageId);
    if (!msg) return null;
    if (!msg.reactions) msg.reactions = {};
    if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
    const idx = msg.reactions[emoji].indexOf(username);
    if (idx >= 0) {
      msg.reactions[emoji].splice(idx, 1);
      if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
    } else { msg.reactions[emoji].push(username); }
    return { messageId, reactions: msg.reactions };
  }

  // ── Edit / Delete ─────────────────────────────────────────────────────────
  editMessage(roomId, messageId, username, newText) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const msg = room.messages.find(m => m.id === messageId && m.username === username);
    if (!msg || msg.type !== 'text') return null;
    msg.text = newText.trim(); msg.editedAt = Date.now();
    return { messageId, text: msg.text, editedAt: msg.editedAt };
  }

  deleteMessage(roomId, messageId, username) {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const idx = room.messages.findIndex(m => m.id === messageId && m.username === username);
    if (idx < 0) return false;
    room.messages.splice(idx, 1);
    if (room.pinnedMessageId === messageId) room.pinnedMessageId = null;
    return true;
  }

  getHistory(roomId, limit = 20) {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    return room.messages.slice(-limit);
  }

  // ── AI: Inline Completion ─────────────────────────────────────────────────
  async getCompletion(roomId, currentText, myUsername, ollamaClient) {
    const context = this.getHistory(roomId, 10)
      .filter(m => m.type === 'text' && m.text)
      .map(m => `${m.username === myUsername ? 'Me' : m.username}: ${m.text}`).join('\n');
    const prompt = `Complete this message naturally. Output ONLY the completion (3-12 words).\nContext:\n${context || '(none)'}\n"${myUsername}" typing: "${currentText}"\nCompletion:`;
    try {
      const lm = ollamaClient.getModel(config.ollama.fastModel);
      const result = await lm.invoke(prompt);
      const c = (result.content || result.text || String(result)).split('\n')[0].replace(/^["`]|["`]$/g, '').trim();
      return c.length > 2 ? c : null;
    } catch { return null; }
  }

  // ── AI: Reply Suggestions ─────────────────────────────────────────────────
  async getAISuggestions(roomId, myUsername, ollamaClient) {
    const history = this.getHistory(roomId, 6);
    if (!history.length) return ['Hello! How are you?', 'Great to connect!', 'What would you like to talk about?'];
    const textMsgs = history.filter(m => m.type === 'text' && m.text);
    if (!textMsgs.length) return ['Nice one!', 'That looks great!', 'Tell me more!'];
    const convo = textMsgs.map(m => `${m.username === myUsername ? 'Me' : m.username}: ${m.text}`).join('\n');
    const prompt = `Help "${myUsername}" reply in a casual chat.\nConversation:\n${convo}\nSuggest exactly 3 short replies (5-20 words).\n1. [reply]\n2. [reply]\n3. [reply]\nOnly output the 3 lines.`;
    try {
      const lm = ollamaClient.getModel(config.ollama.fastModel);
      const result = await lm.invoke(prompt);
      const lines = (result.content || result.text || String(result)).split('\n').map(l => l.trim()).filter(l => /^\d+\./.test(l));
      const s = lines.slice(0, 3).map(l => l.replace(/^\d+\.\s*/, '').replace(/^["']|["']$/g, '').trim()).filter(s => s.length > 2);
      if (s.length >= 2) return s;
    } catch {}
    return ['Interesting!', 'Tell me more about that.', 'I totally agree!'];
  }

  // ── AI: Mood Detection ────────────────────────────────────────────────────
  async getMoodAI(roomId, ollamaClient) {
    const textMsgs = this.getHistory(roomId, 12).filter(m => m.type === 'text' && m.text);
    if (textMsgs.length < 2) return { emoji: '💬', label: 'Just started', color: '#6366f1' };
    const convo = textMsgs.map(m => `${m.username}: ${m.text}`).join('\n');
    const prompt = `Analyze the mood of this chat. Respond ONLY as EMOJI|LABEL|HEX\nExamples: 😄|Upbeat|#10b981  😤|Heated|#ef4444  😂|Hilarious|#f97316  💙|Chill|#3b82f6  🔥|Energetic|#f43f5e\nChat:\n${convo}`;
    try {
      const lm = ollamaClient.getModel(config.ollama.fastModel);
      const result = await lm.invoke(prompt);
      const parts = (result.content || result.text || String(result)).trim().split('\n')[0].split('|');
      if (parts.length === 3) {
        const mood = { emoji: parts[0].trim(), label: parts[1].trim(), color: parts[2].trim() };
        this.moodCache.set(roomId, mood); return mood;
      }
    } catch {}
    return { emoji: '💬', label: 'Chatting', color: '#6366f1' };
  }

  // ── AI: Conversation Summary ──────────────────────────────────────────────
  async getSummaryAI(roomId, ollamaClient) {
    const textMsgs = this.getHistory(roomId, 30).filter(m => m.type === 'text' && m.text);
    if (textMsgs.length < 3) return 'Not enough messages to summarize yet.';
    const convo = textMsgs.map(m => `${m.username}: ${m.text}`).join('\n');
    const prompt = `Summarize this chat in 2-4 bullet points starting with •. No intro.\nChat:\n${convo}`;
    try {
      const lm = ollamaClient.getModel(config.ollama.fastModel);
      const result = await lm.invoke(prompt);
      return (result.content || result.text || String(result)).trim() || 'Could not summarize.';
    } catch { return 'Summary unavailable — AI offline.'; }
  }

  // ── AI: Tone Rewriter ─────────────────────────────────────────────────────
  async getToneRewrite(text, tone, ollamaClient) {
    const guides = {
      formal: 'professional and formal', casual: 'casual and friendly',
      funny: 'funny and lighthearted', empathetic: 'warm and empathetic',
      assertive: 'direct and assertive', flirty: 'playful and lightly flirty',
    };
    const prompt = `Rewrite this message in a ${guides[tone] || 'casual'} tone.\nOriginal: "${text}"\nOutput ONLY the rewritten message, no quotes, no explanation.`;
    try {
      const lm = ollamaClient.getModel(config.ollama.fastModel);
      const result = await lm.invoke(prompt);
      const r = (result.content || result.text || String(result)).split('\n')[0].replace(/^["`]|["`]$/g, '').trim();
      return r.length > 2 ? r : text;
    } catch { return text; }
  }

  // ── AI: Icebreakers ───────────────────────────────────────────────────────
  async getIcebreakers(ollamaClient) {
    const prompt = 'Generate 4 fun, creative conversation starter questions for a group chat. One per line, no bullets, no numbers. Output ONLY the 4 questions.';
    try {
      const lm = ollamaClient.getModel(config.ollama.fastModel);
      const result = await lm.invoke(prompt);
      const lines = (result.content || result.text || String(result)).split('\n').map(l => l.trim()).filter(l => l.length > 5 && l.includes('?')).slice(0, 4);
      if (lines.length >= 2) return lines;
    } catch {}
    return [
      'If you could have dinner with anyone in history, who would it be?',
      'What is the most adventurous thing you have ever done?',
      'If you could live anywhere in the world, where would it be?',
      'What superpower would you choose and why?',
    ];
  }
}

export const socialManager = new SocialManager();
