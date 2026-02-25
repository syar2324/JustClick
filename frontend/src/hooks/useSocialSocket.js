/**
 * useSocialSocket — LISTENERS ONLY hook. Called ONCE in SocialPage.
 */
import { useEffect } from 'react';
import { getSocket } from './useSocket.js';
import { useSocialStore } from '../store/useSocialStore.js';
import toast from 'react-hot-toast';

export function useSocialSocket() {
  const {
    addMessage, addRoom, setActiveRoom, updateParticipants,
    setTyping, setSuggestions, updateReactions, removeMessage, updateMessage,
    setInlineCompletion, setPinnedMessage, renameRoom,
    setRoomMood, setSummary, setIcebreakers, dndMode,
  } = useSocialStore();

  useEffect(() => {
    const s = getSocket();

    const onMessage      = ({ roomId, message }) => addMessage(roomId, message);
    const onJoined       = (roomInfo) => { addRoom(roomInfo); setActiveRoom(roomInfo.id); };
    const onReaction     = ({ roomId, messageId, reactions }) => updateReactions(roomId, messageId, reactions);
    const onMsgDeleted   = ({ roomId, messageId }) => removeMessage(roomId, messageId);
    const onMsgEdited    = ({ roomId, messageId, text, editedAt }) => updateMessage(roomId, messageId, text, editedAt);
    const onSuggestions  = ({ suggestions }) => setSuggestions(suggestions || []);
    const onCompletion   = ({ completion }) => { if (completion) setInlineCompletion(completion); };
    const onError        = ({ message: msg }) => toast.error(msg || 'EchoSphere error');

    // ── NEW listeners ─────────────────────────────────────────────────────
    const onPinned       = ({ roomId, pinnedMessageId, pinnedMessage }) => setPinnedMessage(roomId, pinnedMessageId, pinnedMessage);
    const onRenamed      = ({ roomId, name }) => renameRoom(roomId, name);
    const onMood         = ({ roomId, mood }) => setRoomMood(roomId, mood);
    const onSummary      = ({ summary }) => setSummary(summary);
    const onIcebreakers  = ({ icebreakers }) => setIcebreakers(icebreakers || []);

    const onUserJoined = ({ username, roomId, participants }) => {
      const me = useSocialStore.getState().myUsername;
      const dnd = useSocialStore.getState().dndMode;
      if (username !== me && !dnd) toast.success(`${username} joined!`, { icon: '👋', duration: 3000 });
      updateParticipants(roomId, participants);
    };
    const onUserLeft = ({ username }) => {
      const me = useSocialStore.getState().myUsername;
      const dnd = useSocialStore.getState().dndMode;
      if (username !== me && !dnd) toast(`${username} left`, { icon: '🚪', duration: 3000 });
    };
    const onTyping = ({ roomId, username, isTyping }) => {
      const me = useSocialStore.getState().myUsername;
      if (username !== me) {
        setTyping(roomId, username, isTyping);
        if (isTyping) setTimeout(() => setTyping(roomId, username, false), 3500);
      }
    };

    s.on('social:message',      onMessage);
    s.on('social:joined',       onJoined);
    s.on('social:user_joined',  onUserJoined);
    s.on('social:user_left',    onUserLeft);
    s.on('social:typing',       onTyping);
    s.on('social:suggestions',  onSuggestions);
    s.on('social:completion',   onCompletion);
    s.on('social:reaction',     onReaction);
    s.on('social:msg_deleted',  onMsgDeleted);
    s.on('social:msg_edited',   onMsgEdited);
    s.on('social:pinned',       onPinned);
    s.on('social:room_renamed', onRenamed);
    s.on('social:mood',         onMood);
    s.on('social:summary',      onSummary);
    s.on('social:icebreakers',  onIcebreakers);
    s.on('social:error',        onError);

    return () => {
      s.off('social:message',      onMessage);
      s.off('social:joined',       onJoined);
      s.off('social:user_joined',  onUserJoined);
      s.off('social:user_left',    onUserLeft);
      s.off('social:typing',       onTyping);
      s.off('social:suggestions',  onSuggestions);
      s.off('social:completion',   onCompletion);
      s.off('social:reaction',     onReaction);
      s.off('social:msg_deleted',  onMsgDeleted);
      s.off('social:msg_edited',   onMsgEdited);
      s.off('social:pinned',       onPinned);
      s.off('social:room_renamed', onRenamed);
      s.off('social:mood',         onMood);
      s.off('social:summary',      onSummary);
      s.off('social:icebreakers',  onIcebreakers);
      s.off('social:error',        onError);
    };
  }, []);
}
