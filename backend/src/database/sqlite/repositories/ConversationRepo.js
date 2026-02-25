import { query, run, get } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class ConversationRepo {
  createSession(agentId = null, title = null) {
    const id = uuidv4();
    const now = Date.now();
    run(
      `INSERT INTO sessions (id, user_id, created_at, updated_at, title, agent_id) VALUES (?,?,?,?,?,?)`,
      [id, 'default', now, now, title, agentId]
    );
    return id;
  }

  getSession(id) {
    return get('SELECT * FROM sessions WHERE id = ?', [id]);
  }

  listSessions(limit = 50) {
    return query('SELECT * FROM sessions ORDER BY updated_at DESC LIMIT ?', [limit]);
  }

  updateSessionTitle(id, title) {
    run('UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?', [title, Date.now(), id]);
  }

  deleteSession(id) {
    run('DELETE FROM messages WHERE session_id = ?', [id]);
    run('DELETE FROM sessions WHERE id = ?', [id]);
  }

  addMessage({ sessionId, role, content, agentId, model, toolCalls, metadata }) {
    const id = uuidv4();
    const now = Date.now();
    run(
      `INSERT INTO messages (id, session_id, role, content, agent_id, model, tool_calls, metadata, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [id, sessionId, role, content, agentId || null, model || null,
       toolCalls ? JSON.stringify(toolCalls) : null,
       metadata ? JSON.stringify(metadata) : null, now]
    );
    run('UPDATE sessions SET updated_at = ? WHERE id = ?', [now, sessionId]);
    return id;
  }

  getMessages(sessionId, limit = 50) {
    const rows = query(
      'SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC LIMIT ?',
      [sessionId, limit]
    );
    return rows.map(r => ({
      ...r,
      tool_calls: r.tool_calls ? JSON.parse(r.tool_calls) : null,
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
    }));
  }
}

export const conversationRepo = new ConversationRepo();
