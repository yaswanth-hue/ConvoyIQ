import { pool } from '../config/db.js';

// Write-only logs used for evaluation. Callers attach their own .catch (best-effort).
export const telemetryModel = {
  insertAlert({ tripId, userId, type, detector, detail }) {
    return pool.query(
      'INSERT INTO alerts (trip_id, user_id, type, detector, detail) VALUES (?,?,?,?,?)',
      [tripId, userId ?? null, type, detector ?? null, JSON.stringify(detail)]);
  },
  insertSample({ tripId, userId, lat, lng, speed, ts }) {
    return pool.query(
      'INSERT INTO location_samples (trip_id, user_id, lat, lng, speed, ts) VALUES (?,?,?,?,?,?)',
      [tripId, userId, lat, lng, speed, ts]);
  },
  insertEtaLog({ tripId, userId, targetType, targetId, predictedAt, predictedDurationS, source }) {
    return pool.query(
      `INSERT INTO eta_log (trip_id, user_id, target_type, target_id, predicted_at, predicted_duration_s, source)
       VALUES (?,?,?,?,?,?,?)`,
      [tripId, userId, targetType, targetId, predictedAt, predictedDurationS, source]);
  },
};
