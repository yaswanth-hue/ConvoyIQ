import bcrypt from 'bcryptjs';
import { userModel } from '../models/userModel.js';
import { signToken } from '../services/tokenService.js';
import { authView, userView } from '../views/presenters.js';
import { str } from '../utils/validators.js';

export const authController = {
  async register(req, res) {
    const name = str(req.body?.name).trim();
    const email = str(req.body?.email).trim().toLowerCase();
    const password = str(req.body?.password);
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6) {
      return res.status(400).json({ error: 'Name, valid email and a password of 6+ characters are required' });
    }
    try {
      const id = await userModel.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
      const user = { id, name, email };
      return res.status(201).json(authView(signToken(user), user));
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Email already registered' });
      throw e;
    }
  },

  async login(req, res) {
    const email = str(req.body?.email).trim().toLowerCase();
    const password = str(req.body?.password);
    const u = await userModel.findByEmail(email);
    if (!u || !(await bcrypt.compare(password, u.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    return res.json(authView(signToken(u), u));
  },

  async me(req, res) {
    const u = await userModel.findById(req.user.id);
    if (!u) return res.status(404).json({ error: 'User not found' });
    return res.json(userView(u));
  },
};
