import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import { env } from '../src/config/env.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const schema = fs.readFileSync(path.join(dir, '..', 'database', 'schema.sql'), 'utf8');

const conn = await mysql.createConnection({
  host: env.db.host, port: env.db.port, user: env.db.user, password: env.db.password, multipleStatements: true,
  allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
  ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
});
await conn.query(`CREATE DATABASE IF NOT EXISTS \`${env.db.name}\``);
await conn.query(`USE \`${env.db.name}\``);
await conn.query(schema);
console.log(`Database ready: ${env.db.name}`);
await conn.end();