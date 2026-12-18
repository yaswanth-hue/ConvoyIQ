import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev`        -> http://localhost:5173 (geolocation works on localhost)
// `npm run dev:https`  -> https with a self-signed cert, needed to share location from a phone
export default defineConfig(async () => {
  const plugins = [react()];
  if (process.env.HTTPS) {
    const { default: ssl } = await import('@vitejs/plugin-basic-ssl');
    plugins.push(ssl());
  }
  const backend = process.env.BACKEND_URL || 'http://localhost:4000';
  return {
    plugins,
    server: {
      host: true,
      port: 5173,
      proxy: { '/api': backend, '/socket.io': { target: backend, ws: true } },
    },
  };
});
