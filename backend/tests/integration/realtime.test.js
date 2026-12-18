// Runs the real Express + Socket.IO stack in-process with the database stubbed.
// Takes ~35 s (waits for the signal-lost timeout).
process.env.JWT_SECRET = 'test-secret';
process.env.PRIMARY_DETECTOR = 'fixed';

const http = await import('http');
const jwt = (await import('jsonwebtoken')).default;
const { io } = await import('socket.io-client');
const { setPool } = await import('../../src/config/db.js');
const { stubPool } = await import('../helpers/stubPool.js');
const { createApp } = await import('../../src/app.js');
const { attachRealtime } = await import('../../src/controllers/realtimeController.js');

setPool(stubPool);
const server = http.createServer(createApp());
attachRealtime(server, true);
await new Promise((r) => server.listen(4100, r));

const tok = (id, name) => jwt.sign({ sub: id, name }, 'test-secret');
const M = 1 / 111195;
let pass = 0; let fail = 0;
const check = (l, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${l} ${x}`); if (ok) pass++; else fail++; };
const connect = (t) => new Promise((res, rej) => {
  const s = io('http://localhost:4100', { auth: { token: t } });
  s.on('connect', () => res(s));
  s.on('connect_error', rej);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// REST layer: health + auth guard
const health = await(await fetch('http://localhost:4100/api/health')).json();
check('GET /api/health responds', health.ok === true);
check('trips API rejects requests without a token', (await fetch('http://localhost:4100/api/trips')).status === 401);
check('unknown API route returns 404 JSON', (await fetch('http://localhost:4100/api/nope')).status === 404);

const bad = await connect('garbage').then(() => 'connected', (e) => e.message);
check('socket without valid JWT is rejected', bad === 'unauthorized', `(${bad})`);

const lead = await connect(tok(1, 'Lead'));
const foll = await connect(tok(2, 'Follower'));
const events = []; const routes = []; const regroups = []; let lastState = null; let locs = 0;
foll.on('convoy:event', (e) => events.push(e));
foll.on('route:update', (r) => routes.push(r));
foll.on('regroup:suggestion', (r) => regroups.push(r));
const rallies = [];
foll.on('regroup:rally', (r) => rallies.push(r));
foll.on('location:update', () => locs++);
foll.on('trip:state', (s) => { lastState = s; });

const j1 = await lead.emitWithAck('trip:join', { tripId: 7 });
const j2 = await foll.emitWithAck('trip:join', { tripId: 7 });
check('both members can join; ack carries primary detector', j1.ok && j2.ok && j2.primaryDetector === 'fixed');
check('join with a bad trip id is refused', (await foll.emitWithAck('trip:join', { tripId: 'x' })).ok === false);
check('location update for a trip not joined is refused', (await lead.emitWithAck('location:update', { tripId: 99, lat: 17, lng: 78 })).ok === false);
check('invalid coordinates are refused', (await lead.emitWithAck('location:update', { tripId: 7, lat: 999, lng: 78 })).ok === false);
const noOne = await foll.emitWithAck('regroup:request', { tripId: 7 });
check('regroup request with nobody behind is refused politely', noOne.ok === false, `(${noOne.error})`);

// follower 600 m behind the leader (leader is closer to the destination at lat 17.1)
await lead.emitWithAck('location:update', { tripId: 7, lat: 17 + 600 * M, lng: 78, speed: 15, accuracy: 8 });
await foll.emitWithAck('location:update', { tripId: 7, lat: 17, lng: 78, speed: 10, accuracy: 8 });
await sleep(4800);

check('location update is broadcast to the room', locs >= 1);
const sep = events.find((e) => e.type === 'separation' && e.state === 'start' && e.detector === 'fixed');
check('separation event reaches clients', !!sep, sep ? `(gap ${sep.gapM} m)` : '');
check('follower receives its own route:update toward the destination',
  routes.length >= 1 && routes[0].userId === 2 && routes[0].target.type === 'destination' && routes[0].coordinates.length >= 2,
  routes[0] ? `(source ${routes[0].source}, ${routes[0].durationS}s)` : '');
const fm = lastState?.members.find((m) => m.userId === 2);
check('state snapshot carries per-member ETA, target and gap',
  !!fm?.eta && fm.eta.etaS > 0 && fm.target?.type === 'destination' && fm.gapM > 500,
  fm ? `(eta ${fm.eta?.etaS}s, gap ${fm.gapM} m)` : '');
check('state snapshot carries group ETA summary',
  lastState?.groupEta?.maxS >= lastState?.groupEta?.minS && lastState?.groupEta?.slowestUserId != null);
check('leader is the member closest to the destination', lastState?.leaderId === 1);
const rg = regroups.find((r) => r.userId === 2);
check('auto regroup suggestion is broadcast for the laggard',
  !!rg && rg.target.type === 'rally' && rg.coordinates.length >= 2 && rg.durationS > 0,
  rg ? `(to ${rg.target.name}, ${rg.durationS}s)` : '');
check('everyone is told where to wait, and who is catching up',
  rallies.length >= 1 && rallies[0].target.type === 'rally' && rallies[0].laggards.some((l) => l.userId === 2) && rallies[0].leaderName === 'Lead',
  rallies[0] ? `(${rallies[0].target.name})` : '');
const manual = await foll.emitWithAck('regroup:request', { tripId: 7 });
check('manual regroup request succeeds while someone is behind', manual.ok && manual.count === 1);

console.log('...waiting ~19 s for signal-lost');
for (let i = 0; i < 6; i++) {
  await sleep(3200);
  await lead.emitWithAck('location:update', { tripId: 7, lat: 17 + (600 + 45 * (i + 1)) * M, lng: 78 });
}
check('silent member is reported as signal lost',
  events.some((e) => e.type === 'signal' && e.state === 'lost' && e.userId === 2));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);