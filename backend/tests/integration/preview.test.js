// Route preview endpoint (create-trip screen, before the trip exists). TomTom is off and OSRM points at a closed port, so the
// straight-line estimate is used and the test does not depend on the internet.
process.env.JWT_SECRET = 'test-secret';
process.env.TOMTOM_API_KEY = '';
process.env.OSRM_URL = 'http://127.0.0.1:9';

const http = await import('http');
const { setPool } = await import('../../src/config/db.js');
const { createMemoryPool } = await import('../helpers/memoryPool.js');
const { createApp } = await import('../../src/app.js');

setPool(createMemoryPool());
const server = http.createServer(createApp());
await new Promise((r) => server.listen(4104, r));
const BASE = 'http://localhost:4104/api';

let fail = 0;
const check = (l, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${l} ${x}`); if (!ok) fail++; };
async function call(method, path, body, token) {
    const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => ({})) };
}

const me = await call('POST', '/auth/register', { name: 'Alice', email: 'a@example.com', password: 'secret1' });
const P = (lat, lng) => ({ lat, lng });
const url = '/route/preview'; // works before any trip exists

const full = await call('POST', url, { from: P(17.44, 78.35), waypoints: [P(17.2, 78.6), P(16.9, 78.9)] }, me.body.token);
const r = full.body.route;
check('start + 2 waypoints gives 2 legs that add up to the total', full.status === 200 && r?.legs.length === 2 && Math.abs(r.legs[0].durationS + r.legs[1].durationS - r.durationS) < 1);
check('reports its source and a line to draw', r?.source === 'estimate' && r.coordinates.length >= 2);
check('without a start the first waypoint is the start (1 leg for 2 waypoints)', (await call('POST', url, { waypoints: [P(17.2, 78.6), P(16.9, 78.9)] }, me.body.token)).body.route?.legs.length === 1);
check('a single point and no start has nothing to route (route: null)', (await call('POST', url, { waypoints: [P(17.2, 78.6)] }, me.body.token)).body.route === null);
check('bad coordinates return 400', (await call('POST', url, { waypoints: [P(99, 78)] }, me.body.token)).status === 400);
check('more than 10 waypoints returns 400', (await call('POST', url, { waypoints: Array.from({ length: 11 }, () => P(17, 78)) }, me.body.token)).status === 400);
check('no token returns 401', (await call('POST', url, { waypoints: [P(17.2, 78.6)] })).status === 401);

server.close();
console.log(fail ? `\n${fail} failed` : '\nAll checks passed');
process.exit(fail ? 1 : 0);