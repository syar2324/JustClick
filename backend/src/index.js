import { createServer } from 'http';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { initDB } from './database/sqlite/db.js';
import { streamManager } from './core/StreamManager.js';
import { config } from './config/index.js';
import { chat } from './core/AgentOrchestrator.js';
import { socialManager } from './core/SocialManager.js';
import { ollamaClient } from './llm/OllamaClient.js';
import { execSync } from 'child_process';
import net from 'net';

function freePort(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => {
      try {
        const isWin = process.platform === 'win32';
        if (isWin) {
          const result = execSync(
            `powershell -Command "Get-NetTCPConnection -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess"`,
            { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
          ).trim();
          const pids = [...new Set(result.split('\n').map(p => p.trim()).filter(p => p && p !== '0'))];
          pids.forEach(pid => {
            try { execSync(`taskkill /F /PID ${pid}`, { stdio: 'pipe' }); console.log(`[Port] Freed port ${port} (killed PID ${pid})`); } catch {}
          });
        } else {
          execSync(`fuser -k ${port}/tcp 2>/dev/null || true`, { stdio: 'pipe' });
        }
      } catch {}
      setTimeout(resolve, 500);
    });
    tester.once('listening', () => { tester.close(); resolve(); });
    tester.listen(port, '127.0.0.1');
  });
}

async function main() {
  await freePort(config.port);
  await initDB();

  const app = createApp();
  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (config.frontendOrigins.includes(origin)) return cb(null, true);
        return cb(new Error(`Socket origin not allowed: ${origin}`));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    maxHttpBufferSize: 1e8,
  });

  streamManager.init(io);

  io.on('connection', (socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    socket.on('join_session', ({ sessionId }) => {
      if (sessionId) socket.join(sessionId);
    });

    socket.on('chat:start', async ({ sessionId, message, agentId }) => {
      if (!message?.trim()) return;
      try {
        socket.join(sessionId);
        await chat({ message: message.trim(), sessionId, agentId });
      } catch (err) {
        streamManager.emitError(sessionId, err);
      }
    });

    // ── Social Chat Events ─────────────────────────────────────────────────

    socket.on('social:set_user', ({ username }) => {
      if (!username?.trim()) return;
      socialManager.setUser(socket.id, username.trim());
    });

    socket.on('social:create_room', ({ username }, cb) => {
      if (!username?.trim()) return;
      const name = username.trim();
      const roomId = socialManager.createRoom(name);
      socialManager.joinRoom(roomId, socket.id, name);
      socket.join(roomId);
      socket.emit('social:joined', socialManager.getRoomInfo(roomId));
      const inviteUrl = `${config.frontendUrl || 'http://127.0.0.1:5173'}/social?room=${roomId}`;
      console.log(`[Social] Room created: ${roomId} by ${name}`);
      if (typeof cb === 'function') cb({ roomId, inviteUrl });
      else socket.emit('social:room_created', { roomId, inviteUrl });
    });

    socket.on('social:join_room', ({ roomId, username }) => {
      if (!roomId || !username?.trim()) return;
      socialManager.setUser(socket.id, username.trim());
      const result = socialManager.joinRoom(roomId, socket.id, username.trim());
      if (!result.success) { socket.emit('social:error', { message: result.error }); return; }
      socket.join(roomId);
      socket.to(roomId).emit('social:user_joined', { username: username.trim(), roomId, participants: result.room.participants });
      socket.emit('social:joined', result.room);
    });

    socket.on('social:message', ({ roomId, content }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !content) return;
      if (content.type === 'text' && !content.text?.trim()) return;
      const msg = socialManager.addMessage(roomId, user.username, content);
      if (!msg) return;
      io.to(roomId).emit('social:message', { roomId, message: msg });
      // Schedule disappearing if TTL provided
      if (content.ttlMs && content.ttlMs > 0) {
        socialManager.scheduleDisappearing(roomId, msg.id, content.ttlMs, (rId, mId) => {
          io.to(rId).emit('social:msg_deleted', { roomId: rId, messageId: mId });
        });
      }
    });

    socket.on('social:react', ({ roomId, messageId, emoji }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !messageId || !emoji) return;
      const result = socialManager.addReaction(roomId, messageId, user.username, emoji);
      if (!result) return;
      io.to(roomId).emit('social:reaction', { roomId, ...result });
    });

    socket.on('social:delete_msg', ({ roomId, messageId }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !messageId) return;
      const ok = socialManager.deleteMessage(roomId, messageId, user.username);
      if (!ok) return;
      io.to(roomId).emit('social:msg_deleted', { roomId, messageId });
    });

    socket.on('social:edit_msg', ({ roomId, messageId, newText }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !messageId || !newText?.trim()) return;
      const result = socialManager.editMessage(roomId, messageId, user.username, newText);
      if (!result) return;
      io.to(roomId).emit('social:msg_edited', { roomId, ...result });
    });

    // ── NEW: Pin message ───────────────────────────────────────────────────
    socket.on('social:pin_msg', ({ roomId, messageId }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !messageId) return;
      const result = socialManager.pinMessage(roomId, messageId);
      if (!result) return;
      io.to(roomId).emit('social:pinned', result);
    });

    // ── NEW: Rename room ───────────────────────────────────────────────────
    socket.on('social:rename_room', ({ roomId, name }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !name?.trim()) return;
      const result = socialManager.renameRoom(roomId, name);
      if (!result) return;
      io.to(roomId).emit('social:room_renamed', result);
    });

    // ── NEW: AI Mood ───────────────────────────────────────────────────────
    socket.on('social:request_mood', async ({ roomId }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId) return;
      try {
        const mood = await socialManager.getMoodAI(roomId, ollamaClient);
        socket.emit('social:mood', { roomId, mood });
      } catch { /* silent */ }
    });

    // ── NEW: AI Summary ────────────────────────────────────────────────────
    socket.on('social:request_summary', async ({ roomId }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId) return;
      try {
        const summary = await socialManager.getSummaryAI(roomId, ollamaClient);
        socket.emit('social:summary', { roomId, summary });
      } catch {
        socket.emit('social:summary', { roomId, summary: 'Summary unavailable.' });
      }
    });

    // ── NEW: AI Tone Rewrite ───────────────────────────────────────────────
    socket.on('social:rewrite_tone', async ({ text, tone }) => {
      if (!text?.trim() || !tone) return;
      try {
        const rewritten = await socialManager.getToneRewrite(text, tone, ollamaClient);
        socket.emit('social:tone_result', { rewritten });
      } catch { socket.emit('social:tone_result', { rewritten: text }); }
    });

    // ── NEW: AI Icebreakers ────────────────────────────────────────────────
    socket.on('social:request_icebreakers', async () => {
      try {
        const icebreakers = await socialManager.getIcebreakers(ollamaClient);
        socket.emit('social:icebreakers', { icebreakers });
      } catch {
        socket.emit('social:icebreakers', { icebreakers: ['If you could have dinner with anyone in history, who would it be?', 'What is the most adventurous thing you have ever done?'] });
      }
    });

    socket.on('social:completion', async ({ roomId, currentText }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId || !currentText?.trim() || currentText.length < 3) return;
      try {
        const completion = await socialManager.getCompletion(roomId, currentText, user.username, ollamaClient);
        if (completion) socket.emit('social:completion', { completion });
      } catch { /* silent */ }
    });

    socket.on('social:typing', ({ roomId, isTyping }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId) return;
      socket.to(roomId).emit('social:typing', { roomId, username: user.username, isTyping: Boolean(isTyping) });
    });

    socket.on('social:request_suggestions', async ({ roomId }) => {
      const user = socialManager.getUser(socket.id);
      if (!user?.username || !roomId) return;
      try {
        const suggestions = await socialManager.getAISuggestions(roomId, user.username, ollamaClient);
        socket.emit('social:suggestions', { roomId, suggestions });
      } catch {
        socket.emit('social:suggestions', { roomId, suggestions: ['Interesting!', 'Tell me more.', 'That makes sense!'] });
      }
    });

    socket.on('social:leave_room', () => {
      const result = socialManager.leaveRoom(socket.id);
      if (result) {
        socket.leave(result.roomId);
        socket.to(result.roomId).emit('social:user_left', { username: result.username, roomId: result.roomId });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
      const result = socialManager.disconnect(socket.id);
      if (result?.roomId) {
        io.to(result.roomId).emit('social:user_left', { username: result.username, roomId: result.roomId });
      }
    });
  });

  httpServer.listen(config.port, '0.0.0.0', () => {
    console.log(`\n🚀 AgentOS Backend running on http://0.0.0.0:${config.port}`);
    console.log(`   Local:   http://127.0.0.1:${config.port}`);
    console.log(`   Agents:  http://127.0.0.1:${config.port}/api/agents`);
    console.log(`   Health:  http://127.0.0.1:${config.port}/api/health\n`);
  });
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
