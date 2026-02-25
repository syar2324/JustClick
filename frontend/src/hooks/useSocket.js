import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useChatStore } from '../store/useChatStore.js';
import { useAgentStore } from '../store/useAgentStore.js';
import toast from 'react-hot-toast';

let socket = null;

/**
 * Connection priority:
 * 1) VITE_SOCKET_URL
 * 2) VITE_BACKEND_URL
 * 3) local hostname fallback
 */
function getBackendUrl() {
  const envSocket = import.meta.env.VITE_SOCKET_URL;
  if (envSocket) return envSocket;

  const envBackend = import.meta.env.VITE_BACKEND_URL;
  if (envBackend) return envBackend;

  const h = window.location.hostname;
  const isLocal =
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    h.startsWith('172.') ||
    h.startsWith('100.');

  return isLocal ? `http://${h}:3001` : window.location.origin;
}

export function getSocket() {
  if (!socket) {
    socket = io(getBackendUrl(), { transports: ['websocket', 'polling'] });
  }
  return socket;
}

export function useSocket(sessionId) {
  const { startStreaming, appendToken, finalizeStream, setToolCall, setUIPayload } = useChatStore();
  const { setActiveAgent } = useAgentStore();
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;

  useEffect(() => {
    const s = getSocket();

    if (sessionId) s.emit('join_session', { sessionId });

    const onToken = ({ token, sessionId: sid }) => {
      if (sid === sessionRef.current) appendToken(token);
    };
    const onAgent = ({ agentId, agentName, sessionId: sid }) => {
      if (sid === sessionRef.current) {
        setActiveAgent(agentId);
        startStreaming(agentId);
      }
    };
    const onTool = ({ toolName, input, status }) => {
      setToolCall({ toolName, input, status });
    };
    const onUI = ({ sessionId: sid, agentId, type, data }) => {
      if (sid === sessionRef.current) setUIPayload({ agentId, type, data });
    };
    const onDone = ({ sessionId: sid }) => {
      if (sid === sessionRef.current) finalizeStream(sid);
    };
    const onError = ({ error, sessionId: sid }) => {
      if (sid === sessionRef.current) {
        finalizeStream(sid);
        toast.error(`Agent error: ${error}`);
      }
    };

    s.on('chat:token', onToken);
    s.on('chat:agent', onAgent);
    s.on('chat:tool', onTool);
    s.on('chat:ui', onUI);
    s.on('chat:done', onDone);
    s.on('chat:error', onError);

    return () => {
      s.off('chat:token', onToken);
      s.off('chat:agent', onAgent);
      s.off('chat:tool', onTool);
      s.off('chat:ui', onUI);
      s.off('chat:done', onDone);
      s.off('chat:error', onError);
    };
  }, [sessionId]);

  const sendMessage = (message, agentId) => {
    const s = getSocket();
    s.emit('chat:start', { sessionId: sessionRef.current, message, agentId });
  };

  return { sendMessage, socket: getSocket() };
}

