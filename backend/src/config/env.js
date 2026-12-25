import 'dotenv/config';

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

/** Single place that reads process.env. Everything else imports `env`. */
export const env = {
  port: num(process.env.PORT, 4000),
  jwtSecret: process.env.JWT_SECRET,
  clientOrigins: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : true,
  etaIntervalS: num(process.env.ETA_INTERVAL_S, 180),   // how often a member's ETA is re-routed (it counts down in between)
  regroupAheadS: num(process.env.REGROUP_AHEAD_S, 240), // regroup point = this far ahead of the leader (or the next stop if nearer)
  etaFactor: num(process.env.ETA_FACTOR, 1), // multiplies routed durations (OSRM has no live traffic)
  maxAccuracyM: num(process.env.MAX_ACCURACY_M, 100), // GPS fixes less precise than this are ignored
  primaryDetector: process.env.PRIMARY_DETECTOR === 'fixed' ? 'fixed' : 'window',
  osrmUrl: process.env.OSRM_URL || 'https://router.project-osrm.org',
  tomtomKey: process.env.TOMTOM_API_KEY || '', // empty = no live traffic
  tomtomDailyLimit: num(process.env.TOMTOM_DAILY_LIMIT, 600), // 600 x 31 days stays under 20,000 a month
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: num(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || 'convoyiq',
    // MySQL 8 'caching_sha2_password' without TLS needs this on first login. Local development only: leave it off on a real server and use DB_SSL=true.
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY === 'true',
  },
};