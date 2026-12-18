import http from 'http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { attachRealtime } from './controllers/realtimeController.js';

if (!env.jwtSecret) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env and set it.');
  process.exit(1);
}

const server = http.createServer(createApp());
attachRealtime(server, env.clientOrigins);
server.listen(env.port, () => console.log(`ConvoyIQ backend listening on :${env.port}`));
