import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  app.use(cors({ origin: env.clientOrigins }));
  app.use('/api/trips/:id/messages', express.json({ limit: '2mb' })); // voice notes
  app.use(express.json());
  app.get('/api/health', (_req, res) => res.json({ ok: true, time: Date.now() }));
  app.use('/api', routes);
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}