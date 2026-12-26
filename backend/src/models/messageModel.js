import { pool } from '../config/db.js';

export const messageModel = {
    async list(tripId) {
        const [rows] = await pool.query(
            `SELECT m.id, m.user_id, u.name, m.text, m.audio, m.duration_s, m.ts
         FROM messages m JOIN users u ON u.id = m.user_id
        WHERE m.trip_id = ? ORDER BY m.id DESC LIMIT 30`, [tripId]);
        return rows.reverse();
    },
    async add({ tripId, userId, text, audio, durationS, ts }) {
        const [r] = await pool.query(
            'INSERT INTO messages (trip_id, user_id, text, audio, duration_s, ts) VALUES (?,?,?,?,?,?)',
            [tripId, userId, text, audio, durationS, ts]);
        return r.insertId;
    },
};