import { io } from 'socket.io-client';
import { getToken } from './apiClient.js';

/** One authenticated Socket.IO connection. Event contract: backend/src/controllers/realtimeController.js */
export const connectSocket = () => io(import.meta.env.VITE_API_URL || undefined, { auth: { token: getToken() } });
