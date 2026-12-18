#!/usr/bin/env node
/**
 * Vehicle simulator: three fake vehicles drive a real road route and report
 * through the same Socket.IO API the app uses.
 *
 *   node scripts/simulate.js --code ABC123 --scenario lag
 *
 * Scenarios: stable | lag | jitter | dropout | catchup
 * Options:   --api http://localhost:4000   --start lat,lng   --end lat,lng
 *
 * Route end = the trip's destination if set (recommended: set one in the app),
 * otherwise --end, otherwise a default point in Hyderabad. Coordinates below
 * are approximate and only meant as a demo drive.
 */
import { io } from 'socket.io-client';
import { haversine } from '../src/services/geo.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const API = arg('api', 'http://localhost:4000');
const CODE = String(arg('code', '')).toUpperCase();
const SCENARIO = arg('scenario', 'lag');
const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org';
const parsePt = (s) => { const [lat, lng] = s.split(',').map(Number); return { lat, lng }; };
const DEFAULT_START = { lat: 17.598, lng: 78.486 };   // approx. Kandlakoya, Medchal
const DEFAULT_END = { lat: 17.4401, lng: 78.3489 };   // approx. Gachibowli
const STEP_S = 3;

if (!CODE) {
  console.error('Usage: node scripts/simulate.js --code ABC123 [--scenario stable|lag|jitter|dropout|catchup] [--api URL] [--start lat,lng] [--end lat,lng]');
  process.exit(1);
}

async function http(path, body, token) {
  let r;
  try {
    r = await fetch(`${API}/api${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error(`Cannot reach the backend at ${API} (${e.cause?.code || e.cause?.message || e.message}). Is it running? Start it with "npm run dev" in another terminal.`);
  }
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}

async function ensureUser(name, email) {
  let r = await http('/auth/register', { name, email, password: 'simulate123' });
  if (r.status === 409) r = await http('/auth/login', { email, password: 'simulate123' });
  if (!r.ok) throw new Error(`auth failed for ${email}: ${r.j.error}`);
  return r.j.token;
}

// ---- path along a real road (OSRM) or a straight line ----
async function loadPath(start, end) {
  let coords = null;
  try {
    const url = `${OSRM}/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const j = await res.json();
    if (j.code === 'Ok') coords = j.routes[0].geometry.coordinates;
  } catch (e) { console.warn('OSRM unavailable, using a straight line:', e.message); }
  if (!coords) coords = [[start.lng, start.lat], [end.lng, end.lat]];
  const pts = [];
  let d = 0;
  coords.forEach(([lng, lat], i) => {
    if (i) d += haversine(pts[i - 1], { lat, lng });
    pts.push({ lat, lng, d });
  });
  return { pts, total: d };
}

function pointAt(path, s) {
  s = Math.max(0, Math.min(path.total, s));
  let i = 1;
  while (i < path.pts.length - 1 && path.pts[i].d < s) i++;
  const a = path.pts[i - 1];
  const b = path.pts[i];
  const f = b.d === a.d ? 0 : (s - a.d) / (b.d - a.d);
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
}

// ---- scenarios: distance travelled along the path (m) as a function of time (s) ----
function scenario(name) {
  const V = 16; // m/s ~ 58 km/h
  const lead = { name: 'Sim Lead', email: 'sim.lead@convoyiq.test', dist: (t) => V * t };
  switch (name) {
    case 'stable':
      return [lead,
        { name: 'Sim Mira', email: 'sim.mira@convoyiq.test', dist: (t) => V * t - 90 },
        { name: 'Sim Dev', email: 'sim.dev@convoyiq.test', dist: (t) => V * t - 170 }];
    case 'lag': // Dev slows to 6 m/s after 30 s, so the gap grows ~10 m/s
      return [lead,
        { name: 'Sim Mira', email: 'sim.mira@convoyiq.test', dist: (t) => V * t - 100 },
        { name: 'Sim Dev', email: 'sim.dev@convoyiq.test', dist: (t) => (t < 30 ? V * t - 150 : V * 30 - 150 + 6 * (t - 30)) }];
    case 'jitter': // gap stays under the threshold but GPS noise makes it look wandering
      return [lead,
        { name: 'Sim Mira', email: 'sim.mira@convoyiq.test', dist: (t) => V * t - (330 + 120 * Math.sin(t / 7)), noiseM: 60 },
        { name: 'Sim Dev', email: 'sim.dev@convoyiq.test', dist: (t) => V * t - 150 }];
    case 'dropout': // Mira loses signal 40-80 s
      return [lead,
        { name: 'Sim Mira', email: 'sim.mira@convoyiq.test', dist: (t) => V * t - 100, silent: [[40, 80]] },
        { name: 'Sim Dev', email: 'sim.dev@convoyiq.test', dist: (t) => V * t - 170 }];
    case 'catchup': // Dev falls ~650 m back, then closes the gap
      return [lead,
        { name: 'Sim Mira', email: 'sim.mira@convoyiq.test', dist: (t) => V * t - 100 },
        {
          name: 'Sim Dev', email: 'sim.dev@convoyiq.test', dist: (t) => {
            const gap = t <= 50 ? 150 + 10 * t : t <= 75 ? 650 - 20 * (t - 50) : 150;
            return V * t - gap;
          }
        }];
    default:
      throw new Error(`unknown scenario "${name}"`);
  }
}

const jitter = (m) => (Math.random() - 0.5) * 2 * m / 111195;

async function main() {
  const vehicles = scenario(SCENARIO);
  for (const v of vehicles) {
    v.token = await ensureUser(v.name, v.email);
    const j = await http('/trips/join', { code: CODE }, v.token);
    if (!j.ok) throw new Error(`${v.name} could not join "${CODE}": ${j.j.error}`);
    v.tripId = j.j.id;
  }
  const trip = (await http(`/trips/${vehicles[0].tripId}`, null, vehicles[0].token)).j;
  const end = trip.destLat != null ? { lat: trip.destLat, lng: trip.destLng }
    : arg('end') ? parsePt(arg('end')) : DEFAULT_END;
  const start = arg('start') ? parsePt(arg('start')) : DEFAULT_START;
  if (trip.destLat == null) console.warn('! Trip has no destination: set one in the app so the leader is chosen by progress.');

  const path = await loadPath(start, end);
  console.log(`Scenario "${SCENARIO}", route ${(path.total / 1000).toFixed(1)} km, ${vehicles.length} vehicles. Ctrl+C to stop.`);

  for (const v of vehicles) {
    v.socket = io(API, { auth: { token: v.token } });
    await new Promise((res, rej) => { v.socket.on('connect', res); v.socket.on('connect_error', rej); });
    const ack = await v.socket.emitWithAck('trip:join', { tripId: v.tripId });
    if (!ack.ok) throw new Error(`${v.name}: ${ack.error}`);
  }

  const t0 = Date.now();
  const timer = setInterval(() => {
    const t = (Date.now() - t0) / 1000;
    for (const v of vehicles) {
      if (v.silent?.some(([a, b]) => t >= a && t <= b)) continue;
      const s = v.dist(t);
      const p = pointAt(path, s);
      const speed = Math.max(0, (s - v.dist(t - STEP_S)) / STEP_S);
      v.socket.emit('location:update', {
        tripId: v.tripId,
        lat: p.lat + (v.noiseM ? jitter(v.noiseM) : 0),
        lng: p.lng + (v.noiseM ? jitter(v.noiseM) : 0),
        speed, heading: null, accuracy: 8,
      });
    }
    process.stdout.write(`\r t = ${t.toFixed(0)} s`);
  }, STEP_S * 1000);

  process.on('SIGINT', () => { clearInterval(timer); vehicles.forEach((v) => v.socket.close()); console.log('\nstopped'); process.exit(0); });
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }); // no process.exit(): avoids the libuv assertion on Windows