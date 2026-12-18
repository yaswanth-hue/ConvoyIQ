// Regroup point selection, with routing faked (no network).
import { Planner } from '../../src/services/planner.js';
import { pointAlong, haversine } from '../../src/services/geo.js';

let bad = 0;
const check = (l, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${l} ${ok ? '' : x}`); if (!ok) bad++; };

// straight road heading north, 10 km long, 10 m/s => 1000 s end to end
const LAT0 = 17;
const lat = (m) => LAT0 + m / 111195;
const fakeRoute = async (from, to) => {
    const distanceM = haversine(from, to);
    return { durationS: distanceM / 10, distanceM, coordinates: [[78, from.lat], [78, to.lat]], source: 'osrm' };
};

function setup({ stops = [], leaderAtM = 0, extraMembers = [2] } = {}) {
    const leader = { userId: 1, name: 'Lead', buf: [{ lat: lat(leaderAtM), lng: 78 }], visited: new Set() };
    const members = new Map([[1, leader]]);
    for (const id of extraMembers) members.set(id, { userId: id, name: `M${id}`, buf: [{ lat: lat(-500 * id), lng: 78 }], visited: new Set() });
    const destination = { lat: lat(10000), lng: 78, name: 'Dest' };
    const engine = {
        members, stops,
        getLeader: () => leader,
        targetFor(m) {
            const s = this.stops.find((x) => !m.visited.has(x.id));
            if (s) return { type: 'stop', id: s.id, name: s.name, lat: s.lat, lng: s.lng };
            return { type: 'destination', id: null, name: destination.name, lat: destination.lat, lng: destination.lng };
        },
    };
    const sent = [];
    const planner = new Planner({ engine, sendTo() { }, broadcast: (ev, p) => sent.push([ev, p]), aheadS: 240, routeFn: fakeRoute });
    return { planner, sent, engine };
}
const ev = (sent, name) => sent.filter(([e]) => e === name).map(([, p]) => p);

// ---- geometry helper ----
const pa = pointAlong([[78, lat(0)], [78, lat(1000)], [78, lat(3000)]], 0.5);
check('pointAlong: halfway along a 3 km polyline is 1.5 km', Math.abs(haversine(pa.point, { lat: lat(0), lng: 78 }) - 1500) < 5);
check('pointAlong: returned line is cut at the point', pa.coords.length === 3 && pa.coords[2][1] === pa.point.lat);

// ---- far from everything: wait ~4 min (2.4 km) ahead of the leader ----
{
    const { planner, sent } = setup();
    const n = await planner.regroup([2], { reason: 'auto' });
    const sug = ev(sent, 'regroup:suggestion')[0];
    const ral = ev(sent, 'regroup:rally')[0];
    check('one suggestion for the laggard', n === 1 && sug.userId === 2);
    check('target is a waiting point on the way', sug.target.type === 'rally', JSON.stringify(sug.target));
    const aheadM = haversine({ lat: lat(0), lng: 78 }, sug.target);
    check('waiting point is 240 s x 10 m/s = 2.4 km ahead of the leader', Math.abs(aheadM - 2400) < 15, String(aheadM));
    check('leader needs 240 s to get there', sug.leaderEtaS === 240 && ral.leaderEtaS === 240);
    check('laggard is routed to the waiting point', Math.abs(sug.coordinates[1][1] - sug.target.lat) < 1e-9);
    check('rally announcement lists the laggard and carries the leader route', ral.laggards[0].name === 'M2' && ral.coordinates.length === 2);
}

// ---- next stop nearer than 4 min: meet at the stop ----
{
    const { planner, sent } = setup({ stops: [{ id: 5, name: 'Tea stop', lat: lat(1500), lng: 78, seq: 1 }] });
    await planner.regroup([2]);
    const sug = ev(sent, 'regroup:suggestion')[0];
    check('stop 150 s away -> meet at the stop', sug.target.type === 'stop' && sug.target.name === 'Tea stop' && sug.leaderEtaS === 150, JSON.stringify(sug.target));
}

// ---- next stop farther than 4 min: still a point ahead on the way to it ----
{
    const { planner, sent } = setup({ stops: [{ id: 5, name: 'Far stop', lat: lat(6000), lng: 78, seq: 1 }] });
    await planner.regroup([2]);
    const sug = ev(sent, 'regroup:suggestion')[0];
    check('stop 600 s away -> waiting point 4 min ahead, before the stop', sug.target.type === 'rally' && sug.target.lat < lat(6000));
}

// ---- destination nearer than 4 min: meet at the destination ----
{
    const { planner, sent } = setup({ leaderAtM: 9000 });
    await planner.regroup([2]);
    const sug = ev(sent, 'regroup:suggestion')[0];
    check('destination 100 s away -> meet at the destination', sug.target.type === 'destination' && sug.leaderEtaS === 100);
}

// ---- two laggards share one meeting; it ends when both are back ----
{
    const { planner, sent } = setup({ extraMembers: [2, 3] });
    await Promise.all([planner.regroup([2]), planner.regroup([3])]);
    const sugs = ev(sent, 'regroup:suggestion');
    check('both laggards get the same point', sugs.length === 2 && sugs[0].target.lat === sugs[1].target.lat && sugs[0].target.lng === sugs[1].target.lng);
    const last = ev(sent, 'regroup:rally').pop();
    check('announcement lists both laggards', last.laggards.length === 2);
    planner.laggardRejoined(2);
    const upd = ev(sent, 'regroup:rally').pop();
    check('first rejoin updates the list to the one still behind', upd.laggards.length === 1 && upd.laggards[0].userId === 3 && upd.reason === 'update');
    check('meeting is not cleared yet', ev(sent, 'regroup:clear').length === 0);
    planner.laggardRejoined(3);
    check('last rejoin clears the meeting', ev(sent, 'regroup:clear').length === 1 && planner.rally === null);
}

// ---- later laggard reuses the point while the meeting is on, even after the leader moved on ----
{
    const { planner, sent, engine } = setup({ extraMembers: [2, 3] });
    await planner.regroup([2]);
    const first = ev(sent, 'regroup:suggestion')[0].target;
    engine.members.get(1).buf.push({ lat: lat(2400), lng: 78 }); // leader reached the point
    await planner.regroup([3]);
    const second = ev(sent, 'regroup:suggestion')[1].target;
    check('second laggard is sent to the same point, not a new one further on', second.lat === first.lat && second.lng === first.lng);
}

// ---- ETA refresh interval ----
{
    const { planner, engine } = setup();
    engine.members.get(2).status = 'ok';
    let calls = 0;
    planner.routeFn = async (a, b) => { calls++; return fakeRoute(a, b); };
    planner.etaIntervalMs = 180_000;
    const t0 = Date.now();
    await planner.refreshEtas(t0);
    const first = calls;
    await planner.refreshEtas(t0 + 30_000);
    await planner.refreshEtas(t0 + 120_000);
    check('ETAs are not re-routed after 30 s or 2 min', calls === first, `${calls} vs ${first}`);
    await planner.refreshEtas(t0 + 181_000);
    check('ETAs are re-routed after 3 min', calls > first);
}

process.exit(bad ? 1 : 0);