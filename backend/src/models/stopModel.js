import { pool } from '../config/db.js';

export const stopModel = {
  async list(tripId) {
    const [rows] = await pool.query(
      'SELECT id, name, lat, lng, radius_m, seq FROM stops WHERE trip_id = ? ORDER BY seq', [tripId]);
    return rows;
  },
  async add({ tripId, name, lat, lng, radiusM }) {
    const [[{ nextSeq }]] = await pool.query(
      'SELECT COALESCE(MAX(seq), 0) + 1 AS nextSeq FROM stops WHERE trip_id = ?', [tripId]);
    const [r] = await pool.query(
      'INSERT INTO stops (trip_id, name, lat, lng, radius_m, seq) VALUES (?,?,?,?,?,?)',
      [tripId, name, lat, lng, radiusM, nextSeq]);
    return { id: r.insertId, name, lat, lng, radius_m: radiusM, seq: nextSeq };
  },
  async reorder(tripId, ids) {
    for (const [i, id] of ids.entries()) {
      await pool.query('UPDATE stops SET seq = ? WHERE id = ? AND trip_id = ?', [i + 1, id, tripId]);
    }
  },
  async remove(tripId, stopId) {
    const [r] = await pool.query('DELETE FROM stops WHERE id = ? AND trip_id = ?', [stopId, tripId]);
    return r.affectedRows > 0;
  },
};