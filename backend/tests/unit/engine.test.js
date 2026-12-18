import { ConvoyEngine } from '../../src/services/convoyEngine.js';

const M = 1 / 111195; // degrees of latitude per metre
const BASE = 17.0;
const rand = (i) => ((i * 9301 + 49297) % 233280) / 233280; // deterministic jitter
const firstStart = (evts, userId, detector) =>
  evts.find((e) => e.type === 'separation' && e.state === 'start' && e.userId === userId && e.detector === detector);
const count = (evts, userId, detector) =>
  evts.filter((e) => e.type === 'separation' && e.state === 'start' && e.userId === userId && e.detector === detector).length;

let failed = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${extra}`);
  if (!ok) failed++;
};

// A: one member steadily falls behind (leader 15 m/s, laggard 10 m/s), another stays 100 m back
{
  const eng = new ConvoyEngine({ leaderId: 1 });
  for (let t = 0; t <= 300; t += 3) {
    const ts = t * 1000;
    eng.ingest(1, 'Lead', { lat: BASE + 15 * t * M, lng: 78, ts });
    eng.ingest(2, 'Steady', { lat: BASE + (15 * t - 100) * M, lng: 78, ts });
    eng.ingest(3, 'Laggard', { lat: BASE + 10 * t * M, lng: 78, ts });
  }
  const f = firstStart(eng.events, 3, 'fixed');
  const w = firstStart(eng.events, 3, 'window');
  check('A: fixed detector flags the laggard', !!f, f ? `at ${f.ts / 1000}s (gap ${f.gapM} m)` : '');
  check('A: window detector flags the laggard', !!w, w ? `at ${w.ts / 1000}s (gap ${w.gapM} m)` : '');
  check('A: window detector is slower than fixed (needs sustained gap)', f && w && w.ts > f.ts);
  check('A: steady member never flagged', !firstStart(eng.events, 2, 'fixed') && !firstStart(eng.events, 2, 'window'));
}

// B: GPS jitter around the threshold (gap wanders 300-550 m, no real separation trend)
{
  const eng = new ConvoyEngine({ leaderId: 1 });
  for (let i = 0, t = 0; t <= 300; t += 3, i++) {
    const ts = t * 1000;
    const gap = 300 + 250 * rand(i);
    eng.ingest(1, 'Lead', { lat: BASE + 15 * t * M, lng: 78, ts });
    eng.ingest(2, 'Jittery', { lat: BASE + (15 * t - gap) * M, lng: 78, ts });
  }
  const nf = count(eng.events, 2, 'fixed');
  const nw = count(eng.events, 2, 'window');
  check('B: fixed detector raises false alarms under jitter', nf >= 1, `(${nf} alarms)`);
  check('B: window detector raises fewer alarms than fixed', nw < nf, `(${nw} alarms)`);
}

// C: signal dropout from 60 s to 100 s must read as "lost", not "separated"
{
  const eng = new ConvoyEngine({ leaderId: 1 });
  for (let t = 0; t <= 200; t += 3) {
    const ts = t * 1000;
    eng.ingest(1, 'Lead', { lat: BASE + 15 * t * M, lng: 78, ts });
    if (t < 60 || t > 100) eng.ingest(2, 'Dropout', { lat: BASE + (15 * t - 100) * M, lng: 78, ts });
  }
  const lost = eng.events.find((e) => e.type === 'signal' && e.state === 'lost');
  const back = eng.events.find((e) => e.type === 'signal' && e.state === 'recovered');
  check('C: dropout is reported as signal lost', !!lost, lost ? `at ${lost.ts / 1000}s` : '');
  check('C: recovery is reported', !!back, back ? `at ${back.ts / 1000}s` : '');
  check('C: dropout never raises separation', !eng.events.some((e) => e.type === 'separation'));
}

// D: member catches up after a short gap, so the window detector should stay quiet
{
  const eng = new ConvoyEngine({ leaderId: 1 });
  for (let t = 0; t <= 240; t += 3) {
    const ts = t * 1000;
    const gap = t < 60 ? 100 + 10 * t : Math.max(100, 700 - 15 * (t - 60)); // widens to 700 m then closes
    eng.ingest(1, 'Lead', { lat: BASE + 15 * t * M, lng: 78, ts });
    eng.ingest(2, 'Catchup', { lat: BASE + (15 * t - gap) * M, lng: 78, ts });
  }
  check('D: window detector ignores a member who is catching up', count(eng.events, 2, 'window') === 0,
    `(fixed raised ${count(eng.events, 2, 'fixed')})`);
}

// E: stops - arrival, leaving (hysteresis), group completion, target sequencing, destination arrival
{
  const eng = new ConvoyEngine({
    leaderId: 1,
    stops: [{ id: 10, name: 'Tea stop', lat: BASE + 1000 * M, lng: 78, radiusM: 100, seq: 1 }],
  });
  eng.destination = { lat: BASE + 3000 * M, lng: 78, name: 'Dest' };
  const drive = (from, to) => {
    for (let t = from; t <= to; t += 3) {
      const ts = t * 1000;
      eng.ingest(1, 'Lead', { lat: BASE + 15 * t * M, lng: 78, ts });
      eng.ingest(2, 'Follow', { lat: BASE + (15 * t - 120) * M, lng: 78, ts });
    }
  };
  drive(0, 150);
  const ev = (type, state) => eng.events.filter((e) => e.type === type && e.state === state);
  const arrived = ev('stop', 'arrived');
  check('E: each member gets exactly one arrival event at the stop',
    arrived.length === 2 && new Set(arrived.map((e) => e.userId)).size === 2);
  check('E: leaving the stop is reported once per member', ev('stop', 'left').length === 2);
  check('E: group-complete fires exactly once', ev('stop', 'group-complete').length === 1);
  check('E: after the stop the member target is the destination', eng.targetFor(eng.members.get(2))?.type === 'destination');
  check('E: before visiting, target would have been the stop',
    new ConvoyEngine({ stops: [{ id: 1, name: 'S', lat: 1, lng: 1, seq: 1 }] }).targetFor({ visited: new Set() })?.type === 'stop');
  drive(153, 300);
  check('E: destination arrival is detected for both members', ev('destination', 'arrived').length === 2);
  check('E: no target remains once the destination is reached', eng.targetFor(eng.members.get(2)) === null);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
