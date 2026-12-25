import { Router } from 'express';
import { navController } from '../controllers/navController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler as ah } from '../utils/asyncHandler.js';

const r = Router();
r.use(requireAuth);
// Plan a route before any trip exists: optional start, then stops and the destination.
r.post('/preview', ah(navController.preview));
export default r;