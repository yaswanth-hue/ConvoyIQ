import { haversine } from './geo.js';

/**
 * ConvoyEngine: pure, clock-free convoy monitoring.
 *
 * Time comes only from the `ts` (ms) you pass in, so the same code runs the
 * live server and offline experiments (simulator / evaluation harness).
 *
 * Two separation detectors run side by side on the same data:
 *   fixed  : gap to leader > thresholdM right now.
 *   window : gap > thresholdM for EVERY sample across the last windowS seconds
 *            AND the gap is not closing (least-squares slope of the gap over the
 *            most recent half of the window >= -closingRateMps).
 * Both use hysteresis: a raised flag clears only when gap < thresholdM * clearRatio.
 *
 * Members with no update for lostAfterS are "lost" (signal problem, not
 * separation) and are skipped by the detectors until they report again.
 *
 * Stops: a member "arrives" at a stop when inside its radius, and "leaves" once
 * beyond radius * stopLeaveRatio (hysteresis). A member's target is the first
 * stop they have not visited, then the destination. The group completes a stop
 * once every live member (2+) has visited it.
 */
export const DEFAULTS = {
  thresholdM: 500,
  windowS: 30,
  minSamples: 4,
  closingRateMps: 2,
  clearRatio: 0.8,
  lostAfterS: 15,
  bufferS: 180,
  maxAccuracyM: 100,
  stopLeaveRatio: 1.5,
  destinationRadiusM: 100,
};

const last = (arr) => arr[arr.length - 1];

/** Least-squares slope of g over t, for [{t (s), g (m)}] -> m/s. */
function slope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const tm = points.reduce((a, p) => a + p.t, 0) / n;
  const gm = points.reduce((a, p) => a + p.g, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.t - tm) * (p.g - gm);
    den += (p.t - tm) ** 2;
  }
  return den ? num / den : 0;
}

function nearest(buf, ts) {
  let best = buf[0];
  for (const p of buf) if (Math.abs(p.ts - ts) < Math.abs(best.ts - ts)) best = p;
  return best;
}

export class ConvoyEngine {
  constructor({ leaderId = null, destination = null, stops = [], config = {}, onEvent = () => { } } = {}) {
    this.leaderId = leaderId;
    this.destination = destination; // {lat,lng,name?} | null
    this.cfg = { ...DEFAULTS, ...config };
    this.onEvent = onEvent;
    this.members = new Map();
    this.events = [];
    this.stops = [];
    this.completed = new Set();
    this.setStops(stops);
  }

  setStops(stops) {
    this.stops = [...stops]
      .sort((a, b) => a.seq - b.seq)
      .map((s) => ({ ...s, radiusM: s.radiusM ?? 100 }));
    const ids = new Set(this.stops.map((s) => s.id));
    for (const id of [...this.completed]) if (!ids.has(id)) this.completed.delete(id);
  }

  emit(evt) {
    this.events.push(evt);
    this.onEvent(evt);
  }

  /** s = { lat, lng, ts(ms), speed?, accuracy? }. Returns false if rejected. */
  ingest(userId, name, s) {
    if (s.accuracy != null && s.accuracy > this.cfg.maxAccuracyM) return false;
    let m = this.members.get(userId);
    if (!m) {
      m = {
        userId, name, buf: [], lastTs: 0, status: 'ok',
        flags: { fixed: false, window: false },
        visited: new Set(), inside: new Set(), atDest: false,
      };
      this.members.set(userId, m);
    }
    m.name = name;
    m.buf.push({ lat: s.lat, lng: s.lng, speed: s.speed ?? null, ts: s.ts });
    m.lastTs = s.ts;
    const cutoff = s.ts - this.cfg.bufferS * 1000;
    while (m.buf.length && m.buf[0].ts < cutoff) m.buf.shift();
    if (m.status === 'lost') {
      m.status = 'ok';
      this.emit({ type: 'signal', state: 'recovered', userId, name, ts: s.ts });
    }
    this.evaluate(s.ts);
    return true;
  }

  /** Advance time: marks lost members, checks arrivals, runs the detectors. */
  evaluate(now) {
    const c = this.cfg;
    for (const m of this.members.values()) {
      if (m.status === 'ok' && now - m.lastTs > c.lostAfterS * 1000) {
        m.status = 'lost';
        this.emit({ type: 'signal', state: 'lost', userId: m.userId, name: m.name, ts: now });
      }
    }
    for (const m of this.members.values()) {
      if (m.status === 'ok' && m.buf.length) this.runArrivals(m, now);
    }
    this.checkGroupStops(now);

    const leader = this.getLeader();
    if (!leader) return;
    for (const m of this.members.values()) {
      if (m === leader || m.status !== 'ok' || !m.buf.length) continue;
      this.runDetectors(m, leader, now);
    }
  }

  /** Leader = live member closest to the destination, else the owner, else first live member. */
  getLeader() {
    const live = [...this.members.values()].filter((m) => m.status === 'ok' && m.buf.length);
    if (!live.length) return null;
    if (this.destination) {
      return live.reduce((best, m) =>
        haversine(last(m.buf), this.destination) < haversine(last(best.buf), this.destination) ? m : best);
    }
    return live.find((m) => m.userId === this.leaderId) ?? live[0];
  }

  /** Next point this member is heading to: first unvisited stop, then the destination. */
  targetFor(m) {
    const s = this.stops.find((x) => !m.visited.has(x.id));
    if (s) return { type: 'stop', id: s.id, name: s.name, lat: s.lat, lng: s.lng };
    if (this.destination && !m.atDest) {
      return {
        type: 'destination', id: null, name: this.destination.name || 'Destination',
        lat: this.destination.lat, lng: this.destination.lng,
      };
    }
    return null;
  }

  runArrivals(m, now) {
    const cur = last(m.buf);
    for (const s of this.stops) {
      const d = haversine(cur, s);
      if (!m.inside.has(s.id) && d <= s.radiusM) {
        m.inside.add(s.id);
        if (!m.visited.has(s.id)) {
          m.visited.add(s.id);
          this.emit({ type: 'stop', state: 'arrived', stopId: s.id, stopName: s.name, userId: m.userId, name: m.name, ts: now });
        }
      } else if (m.inside.has(s.id) && d > s.radiusM * this.cfg.stopLeaveRatio) {
        m.inside.delete(s.id);
        this.emit({ type: 'stop', state: 'left', stopId: s.id, stopName: s.name, userId: m.userId, name: m.name, ts: now });
      }
    }
    if (this.destination && !m.atDest && haversine(cur, this.destination) <= this.cfg.destinationRadiusM) {
      m.atDest = true;
      this.emit({ type: 'destination', state: 'arrived', userId: m.userId, name: m.name, ts: now });
    }
  }

  checkGroupStops(now) {
    const live = [...this.members.values()].filter((m) => m.status === 'ok' && m.buf.length);
    if (live.length < 2) return;
    for (const s of this.stops) {
      if (this.completed.has(s.id)) continue;
      if (live.every((m) => m.visited.has(s.id))) {
        this.completed.add(s.id);
        this.emit({ type: 'stop', state: 'group-complete', stopId: s.id, stopName: s.name, ts: now });
      }
    }
  }

  runDetectors(m, leader, now) {
    const c = this.cfg;
    const cur = last(m.buf);
    const gap = haversine(cur, nearest(leader.buf, cur.ts));
    const clearAt = c.thresholdM * c.clearRatio;

    // Detector 1: fixed distance threshold
    const fixedNext = m.flags.fixed ? gap >= clearAt : gap > c.thresholdM;
    this.setFlag(m, 'fixed', fixedNext, gap, leader.userId, now);

    // Detector 2: sustained, non-closing separation over a time window
    let windowNext = m.flags.window;
    if (m.flags.window) {
      windowNext = gap >= clearAt;
    } else {
      const from = now - c.windowS * 1000;
      const w = m.buf.filter((p) => p.ts >= from);
      const covered = w.length >= c.minSamples && w[0].ts <= from + c.windowS * 1000 * 0.2;
      if (covered) {
        const gaps = w.map((p) => haversine(p, nearest(leader.buf, p.ts)));
        const sustained = gaps.every((g) => g > c.thresholdM);
        const pts = w.map((p, i) => ({ t: p.ts / 1000, g: gaps[i] }));
        const recent = pts.slice(Math.floor(pts.length / 2));
        const notClosing = slope(recent) >= -c.closingRateMps;
        windowNext = sustained && notClosing;
      }
    }
    this.setFlag(m, 'window', windowNext, gap, leader.userId, now);
  }

  setFlag(m, detector, next, gap, leaderId, now) {
    if (m.flags[detector] === next) return;
    m.flags[detector] = next;
    this.emit({
      type: 'separation',
      state: next ? 'start' : 'end',
      detector,
      userId: m.userId,
      name: m.name,
      leaderId,
      gapM: Math.round(gap),
      ts: now,
    });
  }

  snapshot(now = Date.now()) {
    const leader = this.getLeader();
    return {
      ts: now,
      leaderId: leader?.userId ?? null,
      members: [...this.members.values()].map((m) => {
        const cur = m.buf.length ? last(m.buf) : null;
        const gapM = leader && m !== leader && cur && m.status === 'ok'
          ? Math.round(haversine(cur, last(leader.buf)))
          : null;
        const t = this.targetFor(m);
        return {
          userId: m.userId,
          name: m.name,
          lat: cur?.lat ?? null,
          lng: cur?.lng ?? null,
          speed: cur?.speed ?? null,
          ts: cur?.ts ?? null,
          status: m.status,
          gapM,
          flags: { ...m.flags },
          target: t ? { type: t.type, name: t.name, id: t.id ?? null } : null,
          visited: m.visited.size,
        };
      }),
    };
  }
}