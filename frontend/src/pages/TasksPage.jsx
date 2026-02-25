import React, { useEffect, useState } from 'react';
import { agentAPI } from '../api/agentAPI.js';
import { Plus, Trash2, CheckCircle2, Circle, Clock, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';
import { format } from 'date-fns';

const STATUSES = ['todo', 'in_progress', 'done'];
const STATUS_LABELS = { todo: 'To Do', in_progress: 'In Progress', done: 'Done' };
const STATUS_ICONS = { todo: Circle, in_progress: Clock, done: CheckCircle2 };
const STATUS_COLORS = { todo: 'text-gray-400', in_progress: 'text-yellow-400', done: 'text-green-400' };
const PRIORITY_COLORS = { low: 'text-blue-400', medium: 'text-yellow-400', high: 'text-red-400' };

function TaskCard({ task, onUpdate, onDelete }) {
  const Icon = STATUS_ICONS[task.status] || Circle;
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-3 group">
      <div className="flex items-start gap-2">
        <button onClick={() => onUpdate(task.id, { status: task.status === 'done' ? 'todo' : task.status === 'todo' ? 'in_progress' : 'done' })}>
          <Icon size={16} className={clsx('mt-0.5 flex-shrink-0 transition-colors', STATUS_COLORS[task.status])} />
        </button>
        <div className="flex-1 min-w-0">
          <p className={clsx('text-sm font-medium', task.status === 'done' ? 'line-through text-gray-500' : 'text-white')}>{task.title}</p>
          {task.description && <p className="text-xs text-gray-500 mt-0.5 truncate">{task.description}</p>}
          <div className="flex items-center gap-2 mt-1">
            <span className={clsx('text-xs', PRIORITY_COLORS[task.priority])}>{task.priority}</span>
            {task.due_date && (
              <span className="text-xs text-gray-500">{format(new Date(task.due_date), 'MMM d')}</span>
            )}
          </div>
        </div>
        <button onClick={() => onDelete(task.id)} className="hidden group-hover:block text-gray-600 hover:text-red-400 ml-1">
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
}

export function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState('medium');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try { setTasks(await agentAPI.listTasks()); }
    catch { toast.error('Failed to load tasks'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const addTask = async () => {
    if (!newTitle.trim()) return;
    try {
      await agentAPI.createTask({ title: newTitle.trim(), priority: newPriority });
      setNewTitle('');
      await load();
      toast.success('Task created');
    } catch { toast.error('Failed to create task'); }
  };

  const updateTask = async (id, data) => {
    await agentAPI.updateTask(id, data);
    await load();
  };

  const deleteTask = async (id) => {
    await agentAPI.deleteTask(id);
    await load();
    toast.success('Task deleted');
  };

  const tasksByStatus = STATUSES.reduce((acc, s) => ({ ...acc, [s]: tasks.filter(t => t.status === s) }), {});

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">Tasks & Reminders</h1>

      <div className="flex gap-2 mb-6">
        <input
          value={newTitle}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addTask()}
          placeholder="Add a new task..."
          className="flex-1 px-4 py-2 bg-gray-800 border border-gray-700 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500"
        />
        <select
          value={newPriority}
          onChange={e => setNewPriority(e.target.value)}
          className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-xl text-sm text-gray-300 focus:outline-none"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <button onClick={addTask} className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm transition-colors">
          <Plus size={16} /> Add
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {STATUSES.map(status => (
          <div key={status} className="bg-gray-900/50 rounded-2xl p-4 border border-gray-800">
            <div className="flex items-center gap-2 mb-3">
              {React.createElement(STATUS_ICONS[status], { size: 14, className: STATUS_COLORS[status] })}
              <span className="font-semibold text-sm text-white">{STATUS_LABELS[status]}</span>
              <span className="ml-auto text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">{tasksByStatus[status].length}</span>
            </div>
            <div className="space-y-2">
              {tasksByStatus[status].map(task => (
                <TaskCard key={task.id} task={task} onUpdate={updateTask} onDelete={deleteTask} />
              ))}
              {tasksByStatus[status].length === 0 && (
                <p className="text-xs text-gray-600 text-center py-4">No tasks here</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
