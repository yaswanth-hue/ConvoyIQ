import { route } from './routing.js';
import { pointAlong } from './geo.js';

const last = (a) => a[a.length - 1];
const RALLY_TTL_MS = 10 * 60_000; // a regroup point older than this is recomputed

/**
 * Planner: per-trip ETA tracking and regroup suggestions.
 *  - ETAs are re-routed every etaIntervalMs per member (default 3 min) or when their target /
 *    the plan changes, never per GPS ping. In between they simply count down.
 *  - Regroup rule: the group meets at a point `aheadS` (default 4 min) ahead of the leader on the
 *    leader's route. If the leader's next stop (or the destination) is nearer than that, they meet
 *    there instead. Laggards are routed to that point; everyone else is told to wait there.
 *    The point is kept until every laggard has rejoined, so a second laggard joins the same meeting.
 */
export class Planner {
  constructor({
    engine, sendTo, broadcast, onPrediction = () => { },
    etaIntervalMs = 180_000, aheadS = 240, routeFn = route,
  }) {
    this.etaIntervalMs = etaIntervalMs;
    this.aheadS = aheadS;
    this.routeFn = routeFn;
    this.laggards = new Set();      // userIds currently being regrouped
    this.rally = null;              // { target, coordinates, etaS, source, ts }
    this.rallyP = null;             // in-flight pick, so two laggards at once share one point
    this.engine = engine;
    this.sendTo = sendTo;           // (userId, event, payload)
    this.broadcast = broadcast;     // (event, payload)
    this.onPrediction = onPrediction;
    this.etas = new Map();          // userId -> { durationS, distanceM, source, ts, target }
    this.lastFetch = new Map();     // userId -> { key, ts }
    this.busy = false;
  }

  async refreshEtas(now, { force = false, reason = 'periodic' } = {}) {
    if (this.busy) return;
    this.busy = true;
    try {
      const jobs = [];
      for (const m of this.engine.members.values()) {
        if (m.status !== 'ok' || !m.buf.length) continue;
        const target = this.engine.targetFor(m);
        if (!target) { this.etas.delete(m.userId); continue; }
        const key = `${target.type}:${target.id ?? 'dest'}`;
        const prev = this.lastFetch.get(m.userId);
        if (!force && prev && prev.key === key && now - prev.ts < this.etaIntervalMs) continue;
        this.lastFetch.set(m.userId, { key, ts: now });
        jobs.push(this.computeFor(m, target, reason));
      }
      await Promise.all(jobs);
    } finally {
      this.busy = false;
    }
  }

  async computeFor(m, target, reason) {
    const r = await this.routeFn(last(m.buf), target);
    const eta = {
      durationS: Math.round(r.durationS),
      distanceM: Math.round(r.distanceM),
      source: r.source,
      ts: Date.now(),
      target: { type: target.type, id: target.id ?? null, name: target.name },
    };
    this.etas.set(m.userId, eta);
    this.sendTo(m.userId, 'route:update', {
      userId: m.userId, target, ...eta, coordinates: r.coordinates, reason,
    });
    this.onPrediction(m.userId, eta);
  }

  /** Remaining ETA per live member (seconds), aged since it was computed. */
  etaMap(now) {
    const out = new Map();
    for (const [uid, e] of this.etas) {
      const m = this.engine.members.get(uid);
      if (!m || m.status !== 'ok') continue;
      out.set(uid, {
        etaS: Math.max(0, Math.round(e.durationS - (now - e.ts) / 1000)),
        distanceM: e.distanceM,
        source: e.source,
        target: e.target,
      });
    }
    return out;
  }

  /** Group-level view: when the last member reaches their next point, and the spread. */
  groupEta(now) {
    const map = this.etaMap(now);
    if (!map.size) return null;
    let max = -1;
    let min = Infinity;
    let slowest = null;
    for (const [uid, e] of map) {
      if (e.etaS > max) { max = e.etaS; slowest = uid; }
      if (e.etaS < min) min = e.etaS;
    }
    return { maxS: max, minS: min, spreadS: max - min, slowestUserId: slowest };
  }

  /** Where the group should stop and wait: the leader's next stop if it is within aheadS, else a point aheadS along the route. */
  async pickRally(leader) {
    const lcur = last(leader.buf);
    const next = this.engine.targetFor(leader); // first unvisited stop, then the destination
    if (!next) {
      return {
        target: { type: 'leader', id: leader.userId, name: `${leader.name}'s position`, lat: lcur.lat, lng: lcur.lng },
        coordinates: null, etaS: 0, source: 'none', ts: Date.now(),
      };
    }
    const r = await this.routeFn(lcur, next);
    if (r.durationS <= this.aheadS) {
      return { target: next, coordinates: r.coordinates, etaS: Math.round(r.durationS), source: r.source, ts: Date.now() };
    }
    const { point, coords } = pointAlong(r.coordinates, this.aheadS / r.durationS);
    const mins = Math.max(1, Math.round(this.aheadS / 60));
    return {
      target: { type: 'rally', id: null, name: `Waiting point (about ${mins} min ahead)`, lat: point.lat, lng: point.lng },
      coordinates: coords, etaS: Math.round(this.aheadS), source: r.source, ts: Date.now(),
    };
  }

  resetRally() {
    this.rally = null;
    this.rallyP = null;
  }

  announceRally(reason) {
    const leader = this.engine.getLeader();
    if (!this.rally || !leader) return;
    this.broadcast('regroup:rally', {
      target: this.rally.target,
      leaderName: leader.name,
      leaderEtaS: this.rally.etaS,
      coordinates: this.rally.coordinates,
      source: this.rally.source,
      laggards: [...this.laggards].map((id) => ({ userId: id, name: this.engine.members.get(id)?.name ?? '' })),
      reason,
      ts: Date.now(),
    });
  }

  /** A laggard caught up. When the last one has, the meeting is over. */
  laggardRejoined(userId) {
    if (!this.laggards.delete(userId)) return;
    if (this.laggards.size) { this.announceRally('update'); return; }
    this.resetRally();
    this.broadcast('regroup:clear', { ts: Date.now() });
  }

  async regroup(userIds, { reason = 'auto' } = {}) {
    const leader = this.engine.getLeader();
    if (!leader || !leader.buf.length) return 0;
    if (this.rally && Date.now() - this.rally.ts > RALLY_TTL_MS) { this.resetRally(); this.laggards.clear(); }
    for (const uid of userIds) if (uid !== leader.userId && this.engine.members.has(uid)) this.laggards.add(uid);

    if (!this.rallyP) {
      this.rallyP = this.pickRally(leader).catch((e) => { this.rallyP = null; throw e; });
    }
    const rally = await this.rallyP;
    this.rally = rally;

    let count = 0;
    for (const uid of userIds) {
      const m = this.engine.members.get(uid);
      if (!m || m === leader || !m.buf.length) continue;
      const r = await this.routeFn(last(m.buf), rally.target);
      this.broadcast('regroup:suggestion', {
        userId: uid,
        name: m.name,
        leaderName: leader.name,
        target: rally.target,
        durationS: Math.round(r.durationS),
        distanceM: Math.round(r.distanceM),
        leaderEtaS: rally.etaS,
        coordinates: r.coordinates,
        source: r.source,
        reason,
        ts: Date.now(),
      });
      count++;
    }
    this.announceRally(reason);
    return count;
  }
}