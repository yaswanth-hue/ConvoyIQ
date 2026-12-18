import { tripModel } from '../models/tripModel.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** Requires the caller to be a member of :id. Sets req.tripId and req.role. */
export const requireMember = asyncHandler(async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad trip id' });
  const role = await tripModel.roleOf(id, req.user.id);
  if (!role) return res.status(403).json({ error: 'Not a member of this trip' });
  req.tripId = id;
  req.role = role;
  next();
});

/** Requires the caller to own :id. */
export const requireOwner = [
  requireMember,
  (req, res, next) => (req.role === 'owner' ? next() : res.status(403).json({ error: 'Owner only' })),
];
