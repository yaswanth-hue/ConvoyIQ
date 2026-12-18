import { pool } from '../config/db.js';

export const userModel = {
  async create({ name, email, passwordHash }) {
    const [r] = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES (?,?,?)', [name, email, passwordHash]);
    return r.insertId;
  },
  async findByEmail(email) {
    const [rows] = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = ?', [email]);
    return rows[0] ?? null;
  },
  async findById(id) {
    const [rows] = await pool.query('SELECT id, name, email FROM users WHERE id = ?', [id]);
    return rows[0] ?? null;
  },
};
