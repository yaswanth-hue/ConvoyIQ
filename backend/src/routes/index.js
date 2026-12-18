import { Router } from 'express';
import authRoutes from './auth.routes.js';
import tripRoutes from './trip.routes.js';

const r = Router();
r.use('/auth', authRoutes);
r.use('/trips', tripRoutes);
export default r;
