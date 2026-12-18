import { pool } from '../config/db.js';

export const tripModel = {
  /** Creates the trip and its owner membership in one transaction; retries on a duplicate code. */
  async createWithOwner({ name, ownerId, destination, makeCode }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      let id = null;
      let code = null;
      for (let i = 0; i < 5 && !id; i++) {
        code = makeCode();
        try {
          const [r] = await conn.query(
            `INSERT INTO trips (code, name, owner_id, destination_lat, destination_lng, destination_name)
             VALUES (?,?,?,?,?,?)`,
            [code, name, ownerId, destination.lat, destination.lng, destination.name]);
          id = r.insertId;
        } catch (e) {
          if (e.code !== 'ER_DUP_ENTRY') throw e;
        }
      }
      if (!id) throw new Error('Could not allocate a trip code');
      await conn.query("INSERT INTO trip_members (trip_id, user_id, role) VALUES (?,?,'owner')", [id, ownerId]);
      await conn.commit();
      return { id, code };
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  },

  async findByCode(code) {
    const [rows] = await pool.query('SELECT id, name, status FROM trips WHERE code = ?', [code]);
    return rows[0] ?? null;
  },

  async addMember(tripId, userId) {
    await pool.query("INSERT IGNORE INTO trip_members (trip_id, user_id, role) VALUES (?,?,'member')", [tripId, userId]);
  },

  async listForUser(userId) {
    const [rows] = await pool.query(
      `SELECT t.id, t.code, t.name, t.status, tm.role
         FROM trips t JOIN trip_members tm ON tm.trip_id = t.id
        WHERE tm.user_id = ? ORDER BY t.created_at DESC`, [userId]);
    return rows;
  },

  async findById(id) {
    const [rows] = await pool.query(
      `SELECT id, code, name, owner_id, status, destination_lat, destination_lng, destination_name
         FROM trips WHERE id = ?`, [id]);
    return rows[0] ?? null;
  },

  async listMembers(tripId) {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, tm.role FROM trip_members tm
         JOIN users u ON u.id = tm.user_id WHERE tm.trip_id = ? ORDER BY tm.joined_at`, [tripId]);
    return rows;
  },

  async roleOf(tripId, userId) {
    const [rows] = await pool.query(
      'SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?', [tripId, userId]);
    return rows[0]?.role ?? null;
  },

  async isMember(tripId, userId) {
    const [rows] = await pool.query(
      'SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?', [tripId, userId]);
    return rows.length > 0;
  },

  async setStatus(id, status) {
    await pool.query('UPDATE trips SET status = ? WHERE id = ?', [status, id]);
  },

  async setDestination(id, dest) {
    await pool.query(
      'UPDATE trips SET destination_lat = ?, destination_lng = ?, destination_name = ? WHERE id = ?',
      [dest.lat, dest.lng, dest.name, id]);
  },

  /** What the live engine needs when a trip room is created. */
  async getPlanBasics(id) {
    const [rows] = await pool.query(
      'SELECT owner_id, destination_lat, destination_lng, destination_name FROM trips WHERE id = ?', [id]);
    return rows[0] ?? null;
  },
};
