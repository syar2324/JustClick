import { Router } from 'express';
import { taskRepo } from '../database/sqlite/repositories/TaskRepo.js';

const router = Router();

router.get('/', (req, res) => {
  const { status } = req.query;
  res.json({ tasks: taskRepo.list(status || null) });
});

router.post('/', (req, res) => {
  const { title, description, priority, dueDate, tags } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });
  const id = taskRepo.create({ title, description, priority, dueDate, tags });
  res.json({ success: true, id });
});

router.put('/:id', (req, res) => {
  const { title, description, status, priority, due_date, tags } = req.body;
  taskRepo.update(req.params.id, { title, description, status, priority, due_date, tags });
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  taskRepo.delete(req.params.id);
  res.json({ success: true });
});

export default router;
