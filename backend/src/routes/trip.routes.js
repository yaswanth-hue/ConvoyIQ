import { Router } from 'express';
import { tripController } from '../controllers/tripController.js';
import { stopController } from '../controllers/stopController.js';
import { navController } from '../controllers/navController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireMember, requireOwner } from '../middleware/tripAccess.js';
import { asyncHandler as ah } from '../utils/asyncHandler.js';

const r = Router();
r.use(requireAuth);

r.post('/', ah(tripController.create));
r.post('/join', ah(tripController.join));
r.get('/', ah(tripController.list));
r.get('/:id', requireMember, ah(tripController.detail));
r.patch('/:id/status', requireOwner, ah(tripController.setStatus));
r.put('/:id/destination', requireOwner, ah(tripController.setDestination));

r.post('/:id/nav-eta', requireMember, ah(navController.eta));
r.post('/:id/stops', requireMember, ah(stopController.add));
r.delete('/:id/stops/:stopId', requireMember, ah(stopController.remove));
export default r;