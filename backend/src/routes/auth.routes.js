import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler as ah } from '../utils/asyncHandler.js';

const r = Router();
r.post('/register', ah(authController.register));
r.post('/login', ah(authController.login));
r.get('/me', requireAuth, ah(authController.me));
export default r;
