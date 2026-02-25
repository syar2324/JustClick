import { query, run, get } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class TaskRepo {
  create({ title, description, priority = 'medium', dueDate, tags }) {
    const id = uuidv4();
    const now = Date.now();
    run(
      `INSERT INTO tasks (id, user_id, title, description, status, priority, due_date, tags, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [id, 'default', title, description || null, 'todo', priority,
       dueDate || null, tags ? JSON.stringify(tags) : null, now, now]
    );
    return id;
  }

  list(status = null) {
    const rows = status
      ? query('SELECT * FROM tasks WHERE status = ? ORDER BY due_date ASC, created_at DESC', [status])
      : query('SELECT * FROM tasks ORDER BY due_date ASC, created_at DESC');
    return rows.map(r => ({ ...r, tags: r.tags ? JSON.parse(r.tags) : [] }));
  }

  update(id, fields) {
    const allowed = { title: 1, description: 1, status: 1, priority: 1, due_date: 1, tags: 1 };
    const entries = Object.entries(fields).filter(([k, v]) => allowed[k] && v !== undefined);
    if (!entries.length) return;
    const setClauses = entries.map(([k]) => `${k} = ?`).join(', ');
    const values = entries.map(([k, v]) => k === 'tags' ? JSON.stringify(v) : v);
    run(`UPDATE tasks SET ${setClauses}, updated_at = ? WHERE id = ?`, [...values, Date.now(), id]);
  }

  delete(id) {
    run('DELETE FROM tasks WHERE id = ?', [id]);
  }
}

export const taskRepo = new TaskRepo();
