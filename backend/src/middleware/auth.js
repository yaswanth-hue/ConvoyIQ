import { verifyToken } from '../services/tokenService.js';

export function requireAuth(req, res, next) {
  const h = req.headers.authorization ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const p = verifyToken(token);
    req.user = { id: Number(p.sub), name: p.name };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
