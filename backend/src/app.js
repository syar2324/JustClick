import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { config } from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import agentRoutes from './routes/agent.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import taskRoutes from './routes/tasks.routes.js';
import healthRoutes from './routes/health.routes.js';
import socialRoutes from './routes/social.routes.js';
import shoppingRoutes from './routes/shopping.routes.js';
import ottRoutes from './routes/ott.routes.js';

// ── Active agents ─────────────────────────────────────────────────────────────
import './agents/SocialAgent.js';
import './agents/ShoppingAgent.js';
import './agents/OTTAgent.js';
import './agents/AISuiteAgent.js';

export function createApp() {
  const app = express();

  app.use(cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (config.frontendOrigins.includes(origin)) return cb(null, true);
      return cb(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '10mb' }));
  app.use(morgan('dev'));

  app.use('/api/agents', agentRoutes);
  app.use('/api/upload', uploadRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/api/social', socialRoutes);
  app.use('/api/shopping', shoppingRoutes);
  app.use('/api/ott', ottRoutes);

  app.get('/', (req, res) => res.json({ name: 'AgentOS API', version: '2.0.0', agents: 3 }));

  app.use(errorHandler);
  return app;
}
