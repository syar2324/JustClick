import { create } from 'zustand';

const USERNAME_KEY  = 'agentOS_social_username';
const PROFILE_KEY   = 'agentOS_social_profile';
const STARRED_KEY   = 'agentOS_social_starred';

function loadProfile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; }
}
function loadStarred() {
  try { return JSON.parse(localStorage.getItem(STARRED_KEY) || '{}'); } catch { return {}; }
}

export const useSocialStore = create((set, get) => ({
  // ── Identity ──────────────────────────────────────────────────────────────
  myUsername: localStorage.getItem(USERNAME_KEY) || null,
  myProfile:  loadProfile(),

  // ── Rooms ─────────────────────────────────────────────────────────────────
  rooms:        {},
  activeRoomId: null,

  // ── Typing ────────────────────────────────────────────────────────────────
  typingUsers: {},

  // ── AI: Suggestions / Completion ──────────────────────────────────────────
  suggestions:           [],
  isFetchingSuggestions: false,
  inlineCompletion:      null,

  // ── AI: Mood (per room) ───────────────────────────────────────────────────
  roomMoods:      {},   // roomId → { emoji, label, color }
  isFetchingMood: false,

  // ── AI: Summary ──────────────────────────────────────────────────────────
  summaryText:      null,
  isFetchingSummary: false,

  // ── AI: Icebreakers ───────────────────────────────────────────────────────
  icebreakers:        [],
  isFetchingIcebreakers: false,

  // ── Pinned messages (per room, tracked locally from server events) ─────────
  pinnedMessages: {},   // roomId → message | null

  // ── Starred messages (local localStorage) ────────────────────────────────
  starredMessages: loadStarred(),  // msgId → message object

  // ── DND mode ─────────────────────────────────────────────────────────────
  dndMode: false,

  // ── Search ────────────────────────────────────────────────────────────────
  searchQuery: '',

  // ── Actions ───────────────────────────────────────────────────────────────

  setUsername: (username) => {
    localStorage.setItem(USERNAME_KEY, username);
    set({ myUsername: username });
  },

  setProfile: (profile) => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    set({ myProfile: profile });
  },

  setActiveRoom: (roomId) => set(s => {
    if (!roomId) return { activeRoomId: null };
    const rooms = { ...s.rooms };
    if (rooms[roomId]) rooms[roomId] = { ...rooms[roomId], unread: 0 };
    return { activeRoomId: roomId, rooms, searchQuery: '' };
  }),

  addRoom: (roomInfo) => set(s => {
    const pinned = { ...s.pinnedMessages };
    if (roomInfo.pinnedMessage) pinned[roomInfo.id] = roomInfo.pinnedMessage;
    return {
      rooms: {
        ...s.rooms,
        [roomInfo.id]: {
          id: roomInfo.id, name: roomInfo.name,
          participants: roomInfo.participants || [],
          messages: roomInfo.recentMessages || [],
          unread: 0, createdAt: roomInfo.createdAt,
          pinnedMessageId: roomInfo.pinnedMessageId || null,
        },
      },
      pinnedMessages: pinned,
    };
  }),

  addMessage: (roomId, message) => set(s => {
    const rooms = { ...s.rooms };
    if (!rooms[roomId]) return {};
    const isActive = s.activeRoomId === roomId;
    rooms[roomId] = {
      ...rooms[roomId],
      messages: [...(rooms[roomId].messages || []), message],
      unread: isActive ? 0 : (rooms[roomId].unread || 0) + 1,
    };
    return { rooms };
  }),

  updateParticipants: (roomId, participants) => set(s => {
    const rooms = { ...s.rooms };
    if (!rooms[roomId]) return {};
    rooms[roomId] = { ...rooms[roomId], participants };
    return { rooms };
  }),

  updateMessage: (roomId, messageId, text, editedAt) => set(s => {
    const rooms = { ...s.rooms };
    if (!rooms[roomId]) return {};
    rooms[roomId] = { ...rooms[roomId], messages: (rooms[roomId].messages || []).map(m => m.id === messageId ? { ...m, text, editedAt } : m) };
    return { rooms };
  }),

  updateReactions: (roomId, messageId, reactions) => set(s => {
    const rooms = { ...s.rooms };
    if (!rooms[roomId]) return {};
    rooms[roomId] = { ...rooms[roomId], messages: (rooms[roomId].messages || []).map(m => m.id === messageId ? { ...m, reactions } : m) };
    return { rooms };
  }),

  removeMessage: (roomId, messageId) => set(s => {
    const rooms = { ...s.rooms };
    if (!rooms[roomId]) return {};
    rooms[roomId] = { ...rooms[roomId], messages: (rooms[roomId].messages || []).filter(m => m.id !== messageId) };
    // Clear pin if deleted
    const pinned = { ...s.pinnedMessages };
    if (pinned[roomId]?.id === messageId) pinned[roomId] = null;
    return { rooms, pinnedMessages: pinned };
  }),

  renameRoom: (roomId, name) => set(s => {
    const rooms = { ...s.rooms };
    if (!rooms[roomId]) return {};
    rooms[roomId] = { ...rooms[roomId], name };
    return { rooms };
  }),

  setPinnedMessage: (roomId, pinnedMessageId, pinnedMessage) => set(s => {
    const rooms = { ...s.rooms };
    if (rooms[roomId]) rooms[roomId] = { ...rooms[roomId], pinnedMessageId };
    return {
      rooms,
      pinnedMessages: { ...s.pinnedMessages, [roomId]: pinnedMessage },
    };
  }),

  setTyping: (roomId, username, isTyping) => set(s => {
    const typingUsers = { ...s.typingUsers };
    const current = new Set(typingUsers[roomId] || []);
    if (isTyping) current.add(username); else current.delete(username);
    typingUsers[roomId] = current;
    return { typingUsers };
  }),

  // AI
  setSuggestions: (suggestions) => set({ suggestions, isFetchingSuggestions: false }),
  setFetchingSuggestions: (v) => set({ isFetchingSuggestions: v }),
  setInlineCompletion: (text) => set({ inlineCompletion: text }),

  setRoomMood: (roomId, mood) => set(s => ({ roomMoods: { ...s.roomMoods, [roomId]: mood }, isFetchingMood: false })),
  setFetchingMood: (v) => set({ isFetchingMood: v }),

  setSummary: (text) => set({ summaryText: text, isFetchingSummary: false }),
  setFetchingSummary: (v) => set({ isFetchingSummary: v }),

  setIcebreakers: (list) => set({ icebreakers: list, isFetchingIcebreakers: false }),
  setFetchingIcebreakers: (v) => set({ isFetchingIcebreakers: v }),

  // DND
  setDndMode: (v) => set({ dndMode: v }),

  // Search
  setSearchQuery: (q) => set({ searchQuery: q }),

  // Starred messages (localStorage)
  toggleStar: (message) => set(s => {
    const starred = { ...s.starredMessages };
    if (starred[message.id]) {
      delete starred[message.id];
    } else {
      starred[message.id] = message;
    }
    localStorage.setItem(STARRED_KEY, JSON.stringify(starred));
    return { starredMessages: starred };
  }),

  getActiveRoom: () => {
    const { rooms, activeRoomId } = get();
    return activeRoomId ? rooms[activeRoomId] : null;
  },
}));
