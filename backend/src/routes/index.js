import { Router } from 'express';
import authRoutes from './auth.routes.js';
import tripRoutes from './trip.routes.js';
import geocodeRoutes from './geocode.routes.js';
import routingRoutes from './routing.routes.js';

const r = Router();
r.use('/auth', authRoutes);
r.use('/trips', tripRoutes);
r.use('/geocode', geocodeRoutes);
r.use('/route', routingRoutes);
export default r;