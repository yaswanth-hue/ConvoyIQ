// Exercises routes -> middleware -> controllers -> models -> views over real HTTP,
// with the database replaced by tests/helpers/memoryPool.js.
process.env.JWT_SECRET = 'test-secret';

const http = await import('http');
const { setPool } = await import('../../src/config/db.js');
const { createMemoryPool } = await import('../helpers/memoryPool.js');
const { createApp } = await import('../../src/app.js');

setPool(createMemoryPool());
const server = http.createServer(createApp());
await new Promise((r) => server.listen(4101, r));
const BASE = 'http://localhost:4101/api';

let pass = 0; let fail = 0;
const check = (l, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${l} ${x}`); if (ok) pass++; else fail++; };
async function call(method, path, body, token) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

// ---- auth ----
const a = await call('POST', '/auth/register', { name: 'Alice', email: 'Alice@Example.com', password: 'secret1' });
check('register returns 201 + token + user view (no password hash)', a.status === 201 && !!a.body.token && a.body.user.email === 'alice@example.com' && !('password_hash' in a.body.user));
check('duplicate email returns 409', (await call('POST', '/auth/register', { name: 'A2', email: 'alice@example.com', password: 'secret1' })).status === 409);
check('invalid registration returns 400', (await call('POST', '/auth/register', { name: '', email: 'nope', password: '1' })).status === 400);
check('login with the right password works', (await call('POST', '/auth/login', { email: 'alice@example.com', password: 'secret1' })).status === 200);
check('login with the wrong password returns 401', (await call('POST', '/auth/login', { email: 'alice@example.com', password: 'wrong' })).status === 401);
const me = await call('GET', '/auth/me', undefined, a.body.token);
check('/auth/me returns the user', me.status === 200 && me.body.name === 'Alice');
const A = a.body.token;
const B = (await call('POST', '/auth/register', { name: 'Bob', email: 'bob@example.com', password: 'secret1' })).body.token;
const C = (await call('POST', '/auth/register', { name: 'Carol', email: 'carol@example.com', password: 'secret1' })).body.token;

// ---- trips ----
const t = await call('POST', '/trips', { name: 'Hyderabad run', destination: { lat: 17.44, lng: 78.35, name: 'Gachibowli' } }, A);
check('create trip returns 201 with a 6-character code', t.status === 201 && /^[A-Z2-9]{6}$/.test(t.body.code), `(${t.body.code})`);
check('create trip with bad destination returns 400', (await call('POST', '/trips', { name: 'x', destination: { lat: 999, lng: 0 } }, A)).status === 400);
check('create trip without a name returns 400', (await call('POST', '/trips', {}, A)).status === 400);
const tripId = t.body.id;

check('join with an unknown code returns 404', (await call('POST', '/trips/join', { code: 'ZZZZZZ' }, B)).status === 404);
const j = await call('POST', '/trips/join', { code: t.body.code.toLowerCase() }, B);
check('join with a lower-case code works', j.status === 200 && j.body.id === tripId);
const list = await call('GET', '/trips', undefined, B);
check('trip list shows the joined trip with role "member"', list.body.length === 1 && list.body[0].role === 'member');

const d = await call('GET', `/trips/${tripId}`, undefined, B);
check('trip detail view has the camelCase contract the frontend uses',
  d.status === 200 && d.body.ownerId === 1 && d.body.destLat === 17.44 && d.body.destName === 'Gachibowli'
  && d.body.members.length === 2 && Array.isArray(d.body.stops) && d.body.code === t.body.code);
check('non-member cannot read a trip (403)', (await call('GET', `/trips/${tripId}`, undefined, C)).status === 403);
check('bad trip id returns 400', (await call('GET', '/trips/abc', undefined, B)).status === 400);

// ---- owner-only actions ----
check('member cannot change trip status (403)', (await call('PATCH', `/trips/${tripId}/status`, { status: 'active' }, B)).status === 403);
check('owner can start the trip', (await call('PATCH', `/trips/${tripId}/status`, { status: 'active' }, A)).body.status === 'active');
check('invalid status returns 400', (await call('PATCH', `/trips/${tripId}/status`, { status: 'flying' }, A)).status === 400);
check('member cannot change destination (403)', (await call('PUT', `/trips/${tripId}/destination`, { lat: 1, lng: 1 }, B)).status === 403);
check('invalid destination returns 400', (await call('PUT', `/trips/${tripId}/destination`, { lat: 999, lng: 1 }, A)).status === 400);
const nd = await call('PUT', `/trips/${tripId}/destination`, { lat: 17.5, lng: 78.4, name: 'New place' }, A);
check('owner can change the destination', nd.status === 200 && nd.body.destination.name === 'New place');
check('detail reflects the new destination', (await call('GET', `/trips/${tripId}`, undefined, A)).body.destLat === 17.5);
const cleared = await call('PUT', `/trips/${tripId}/destination`, {}, A);
check('destination can be cleared', cleared.status === 200 && cleared.body.destination === null);

// ---- stops (any member) ----
const s1 = await call('POST', `/trips/${tripId}/stops`, { name: 'Tea stop', lat: 17.5, lng: 78.4, radiusM: 5000 }, B);
check('member can add a stop; radius is clamped; seq starts at 1', s1.status === 201 && s1.body.radiusM === 1000 && s1.body.seq === 1);
const s2 = await call('POST', `/trips/${tripId}/stops`, { name: 'Fuel', lat: 17.6, lng: 78.5 }, A);
check('second stop gets seq 2 and the default radius', s2.body.seq === 2 && s2.body.radiusM === 100);
check('invalid stop returns 400', (await call('POST', `/trips/${tripId}/stops`, { name: '', lat: 0, lng: 0 }, A)).status === 400);
check('non-member cannot add a stop (403)', (await call('POST', `/trips/${tripId}/stops`, { name: 'x', lat: 1, lng: 1 }, C)).status === 403);
check('detail lists both stops in order', (await call('GET', `/trips/${tripId}`, undefined, A)).body.stops.map((s) => s.name).join() === 'Tea stop,Fuel');
check('stop can be removed', (await call('DELETE', `/trips/${tripId}/stops/${s1.body.id}`, undefined, A)).status === 200);
check('removing an unknown stop returns 404', (await call('DELETE', `/trips/${tripId}/stops/9999`, undefined, A)).status === 404);

// ---- ended trips ----
await call('PATCH', `/trips/${tripId}/status`, { status: 'ended' }, A);
check('joining an ended trip returns 410', (await call('POST', '/trips/join', { code: t.body.code }, C)).status === 410);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
