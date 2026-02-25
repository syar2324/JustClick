/**
 * socialActions.js — Direct socket emit functions (NOT hooks).
 */
import { getSocket } from '../hooks/useSocket.js';
import { useSocialStore } from '../store/useSocialStore.js';

export const socialActions = {
  setUsername(username, profile = null) {
    useSocialStore.getState().setUsername(username);
    if (profile) useSocialStore.getState().setProfile(profile);
    getSocket().emit('social:set_user', { username });
  },

  createRoom(username) {
    return new Promise((resolve) => {
      const s = getSocket();
      s.emit('social:set_user', { username });
      const patch = (data) => ({ ...data, inviteUrl: `${window.location.origin}/social?room=${data.roomId}` });
      s.emit('social:create_room', { username }, (data) => { if (data) resolve(patch(data)); });
      s.once('social:room_created', (data) => resolve(patch(data)));
    });
  },

  joinRoom(roomId, username) {
    getSocket().emit('social:join_room', { roomId: roomId.toUpperCase(), username });
  },

  sendMessage(roomId, content) {
    getSocket().emit('social:message', { roomId, content });
  },

  sendTyping(roomId, isTyping) {
    getSocket().emit('social:typing', { roomId, isTyping });
  },

  requestSuggestions(roomId) {
    useSocialStore.getState().setFetchingSuggestions(true);
    getSocket().emit('social:request_suggestions', { roomId });
  },

  reactToMessage(roomId, messageId, emoji) {
    getSocket().emit('social:react', { roomId, messageId, emoji });
  },

  deleteMessage(roomId, messageId) {
    getSocket().emit('social:delete_msg', { roomId, messageId });
  },

  editMessage(roomId, messageId, newText) {
    getSocket().emit('social:edit_msg', { roomId, messageId, newText });
  },

  requestCompletion(roomId, currentText) {
    getSocket().emit('social:completion', { roomId, currentText });
  },

  leaveRoom() {
    getSocket().emit('social:leave_room');
    useSocialStore.getState().setActiveRoom(null);
  },

  // ── NEW ────────────────────────────────────────────────────────────────────

  pinMessage(roomId, messageId) {
    getSocket().emit('social:pin_msg', { roomId, messageId });
  },

  renameRoom(roomId, name) {
    getSocket().emit('social:rename_room', { roomId, name });
  },

  requestMood(roomId) {
    useSocialStore.getState().setFetchingMood(true);
    getSocket().emit('social:request_mood', { roomId });
  },

  requestSummary(roomId) {
    useSocialStore.getState().setFetchingSummary(true);
    getSocket().emit('social:request_summary', { roomId });
  },

  rewriteTone(text, tone) {
    return new Promise((resolve) => {
      const s = getSocket();
      s.once('social:tone_result', ({ rewritten }) => resolve(rewritten));
      s.emit('social:rewrite_tone', { text, tone });
    });
  },

  requestIcebreakers() {
    useSocialStore.getState().setFetchingIcebreakers(true);
    getSocket().emit('social:request_icebreakers');
  },

  starMessage(message) {
    useSocialStore.getState().toggleStar(message);
  },
};
