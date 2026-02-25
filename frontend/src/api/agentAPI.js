import axios from 'axios';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://127.0.0.1:3001';
const api = axios.create({ baseURL: `${BACKEND_URL}/api` });

export const agentAPI = {
  listAgents: () => api.get('/agents').then(r => r.data.agents),
  getAgent: (id) => api.get(`/agents/${id}`).then(r => r.data),
  chat: (message, sessionId, agentId) =>
    api.post('/agents/chat', { message, sessionId, agentId }).then(r => r.data),
  agentChat: (agentId, message, sessionId) =>
    api.post(`/agents/${agentId}/chat`, { message, sessionId }).then(r => r.data),
  listSessions: () => api.get('/agents/sessions/list').then(r => r.data.sessions),
  getMessages: (sessionId) => api.get(`/agents/sessions/${sessionId}/messages`).then(r => r.data.messages),
  deleteSession: (sessionId) => api.delete(`/agents/sessions/${sessionId}`).then(r => r.data),
  getHealth: () => api.get('/health').then(r => r.data),
  getModels: () => api.get('/health/models').then(r => r.data.models),
  pullModel: (model) => api.post('/health/models/pull', { model }).then(r => r.data),
  uploadFile: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  },
  listDocuments: () => api.get('/upload/documents').then(r => r.data.documents),
  listTasks: (status) => api.get('/tasks', { params: { status } }).then(r => r.data.tasks),
  createTask: (data) => api.post('/tasks', data).then(r => r.data),
  updateTask: (id, data) => api.put(`/tasks/${id}`, data).then(r => r.data),
  deleteTask: (id) => api.delete(`/tasks/${id}`).then(r => r.data),
};
