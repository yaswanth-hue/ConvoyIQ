import mysql from 'mysql2/promise';
import { env } from './env.js';

export let pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
});

/** Test seam: integration tests swap in an in-memory stub. Models read `pool` at call time. */
export function setPool(p) {
  pool = p;
}