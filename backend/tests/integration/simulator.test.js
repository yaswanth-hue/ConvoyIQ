// Runs scripts/simulate.js as a real child process against the in-process server
// (database = in-memory fake). Takes ~22 s. Routing falls back to a straight line if OSRM is unreachable.
process.env.JWT_SECRET = 'test-secret';

const http = await import('http');
const { spawn } = await import('child_process');
const { fileURLToPath } = await import('url');
const { io } = await import('socket.io-client');
const { setPool } = await import('../../src/config/db.js');
const { createMemoryPool } = await import('../helpers/memoryPool.js');
const { createApp } = await import('../../src/app.js');
const { attachRealtime } = await import('../../src/controllers/realtimeController.js');

setPool(createMemoryPool());
const server = http.createServer(createApp());
attachRealtime(server, true);
await new Promise((r) => server.listen(4102, r));
const API = 'http://localhost:4102';

let pass = 0; let fail = 0;
const check = (l, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${l} ${x}`); if (ok) pass++; else fail++; };
const post = async (path, body, token) => (await fetch(`${API}/api${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
})).json();

// the human owner creates a trip with a destination and watches it
const owner = await post('/auth/register', { name: 'Owner', email: 'owner@example.com', password: 'secret1' });
const trip = await post('/trips', { name: 'Sim trip', destination: { lat: 17.4401, lng: 78.3489, name: 'Gachibowli' } }, owner.token);
const watcher = io(API, { auth: { token: owner.token } });
await new Promise((r) => watcher.on('connect', r));
const first = {}; let last = null;
watcher.on('trip:state', (s) => { last = s; for (const m of s.members) if (m.lat != null && !first[m.name]) first[m.name] = { lat: m.lat, lng: m.lng }; });
await watcher.emitWithAck('trip:join', { tripId: trip.id });

const root = fileURLToPath(new URL('../../', import.meta.url));
const child = spawn(process.execPath, ['scripts/simulate.js', '--code', trip.code, '--scenario', 'lag', '--api', API], { cwd: root });
let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });

await new Promise((r) => setTimeout(r, 22000));
child.kill('SIGINT');

check('simulator announced the scenario', /Scenario "lag"/.test(out), `(${out.split('\n').find((l) => l.includes('Scenario')) ?? out.slice(0, 120)})`);
const names = (last?.members ?? []).map((m) => m.name).sort().join(', ');
check('three simulated vehicles joined and report positions', names === 'Sim Dev, Sim Lead, Sim Mira', `(${names})`);
const lead = last?.members.find((m) => m.name === 'Sim Lead');
const mira = last?.members.find((m) => m.name === 'Sim Mira');
const dev = last?.members.find((m) => m.name === 'Sim Dev');
check('the lead vehicle is the one closest to the destination', last?.leaderId === lead?.userId);
check('lead vehicle moved toward the destination', first['Sim Lead'] && first['Sim Lead'].lat - lead.lat > 0.001, first['Sim Lead'] ? `(moved ${Math.round((first['Sim Lead'].lat - lead.lat) * 111195)} m south)` : '');
check('Mira keeps roughly her 100 m offset', mira?.gapM > 50 && mira?.gapM < 220, `(gap ${mira?.gapM} m)`);
check('Dev is following the scripted 150 m offset before slowing down', dev?.gapM > 80 && dev?.gapM < 260, `(gap ${dev?.gapM} m)`);
check('nobody is flagged yet (no false alarm on a healthy convoy)', last?.members.every((m) => !m.flags.fixed && !m.flags.window));
check('everyone gets an ETA to the destination', last?.members.every((m) => m.eta?.target.type === 'destination'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
