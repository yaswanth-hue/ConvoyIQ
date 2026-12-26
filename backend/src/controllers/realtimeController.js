import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { tripModel } from '../models/tripModel.js';
import { stopModel } from '../models/stopModel.js';
import { telemetryModel } from '../models/telemetryModel.js';
import { verifyToken } from '../services/tokenService.js';
import { ConvoyEngine } from '../services/convoyEngine.js';
import { Planner } from '../services/planner.js';
import { stopView } from '../views/presenters.js';
import { isLat, isLng, num } from '../utils/validators.js';

/**
 * Socket.IO contract (client <-> server)
 *
 * connect with   io(URL, { auth: { token } })
 * emit  'trip:join'        { tripId }  -> ack { ok, state, primaryDetector }
 * emit  'trip:leave'       { tripId }
 * emit  'location:update'  { tripId, lat, lng, speed?, heading?, accuracy? } -> ack { ok }
 * emit  'regroup:request'  { tripId }  -> ack { ok, count }   (routes everyone currently behind)
 *
 * on 'location:update'     { userId, name, lat, lng, speed, heading, accuracy, ts }
 * on 'trip:state'          every 2 s: { ts, leaderId, groupEta, members:[{ userId, name, lat, lng,
 *                            speed, ts, status:'ok'|'lost', gapM, flags:{fixed,window},
 *                            target:{type,name,id}|null, visited, eta:{etaS,distanceM,source,target}|null }] }
 * on 'convoy:event'        separation {state,detector,gapM} | signal {state:'lost'|'recovered'}
 *                          | stop {state:'arrived'|'left'|'group-complete', stopName}
 *                          | destination {state:'arrived'}
 * on 'route:update'        (to that member only) { target, durationS, distanceM, coordinates, source, reason }
 * on 'regroup:suggestion'  { userId, name, leaderName, target, durationS, distanceM, leaderEtaS,
 *                            coordinates, source, reason }
 * on 'regroup:rally'      { target:{type:'rally'|'stop'|'destination'|'leader',name,lat,lng}, leaderName,
 *                            leaderEtaS, coordinates (leader's route to it), laggards:[{userId,name}], reason }
 *                          everyone not behind should wait at target; laggards get 'regroup:suggestion'
 * on 'regroup:clear'       the last laggard rejoined, the meeting is over
 * on 'trip:plan'           { destination, stops }   whenever the plan changes
 *
 * The server stamps every update with its own receive time, so phone clock skew
 * cannot corrupt detection.
 */

const PRIMARY = env.primaryDetector;
const SAMPLE_WRITE_MS = 30_000;
const TICK_MS = 2_000;

const rooms = new Map();   // tripId -> { tripId, engine, planner, lastWrite }
const loading = new Map(); // tripId -> Promise<room> (prevents duplicate engines)
const roomName = (id) => `trip:${id}`;
const userRoom = (tripId, uid) => `trip:${tripId}:user:${uid}`;
const logErr = (label) => (e) => console.error(`${label}:`, e.message);

let io;

async function loadPlan(tripId) {
  const t = await tripModel.getPlanBasics(tripId);
  if (!t) throw new Error('trip not found');
  const stops = (await stopModel.list(tripId)).map(stopView);
  const destination = t.destination_lat != null
    ? { lat: t.destination_lat, lng: t.destination_lng, name: t.destination_name }
    : null;
  return { ownerId: t.owner_id, destination, stops };
}

function onEngineEvent(room, evt) {
  io.to(roomName(room.tripId)).emit('convoy:event', evt);
  telemetryModel.insertAlert({
    tripId: room.tripId, userId: evt.userId, type: `${evt.type}:${evt.state}`, detector: evt.detector, detail: evt,
  }).catch(logErr('alert insert failed'));
  if (evt.type === 'separation' && evt.state === 'start' && evt.detector === PRIMARY) {
    room.planner.regroup([evt.userId], { reason: 'auto' }).catch(logErr('regroup failed'));
  }
  if (evt.type === 'separation' && evt.state === 'end' && evt.detector === PRIMARY) {
    room.planner.laggardRejoined(evt.userId);
  }
}

async function createRoom(tripId) {
  const plan = await loadPlan(tripId);
  const room = { tripId, lastWrite: new Map() };
  room.engine = new ConvoyEngine({
    leaderId: plan.ownerId,
    destination: plan.destination,
    stops: plan.stops,
    config: { maxAccuracyM: env.maxAccuracyM },
    onEvent: (evt) => onEngineEvent(room, evt),
  });
  room.planner = new Planner({
    engine: room.engine,
    sendTo: (uid, ev, p) => io.to(userRoom(tripId, uid)).emit(ev, { ...p, tripId }),
    broadcast: (ev, p) => io.to(roomName(tripId)).emit(ev, { ...p, tripId }),
    etaIntervalMs: env.etaIntervalS * 1000,
    aheadS: env.regroupAheadS,
    onPrediction: (uid, eta) => telemetryModel.insertEtaLog({
      tripId, userId: uid, targetType: eta.target.type, targetId: eta.target.id,
      predictedAt: eta.ts, predictedDurationS: eta.durationS, source: eta.source,
    }).catch(logErr('eta_log insert failed')),
  });
  return room;
}

function loadRoom(tripId) {
  const existing = rooms.get(tripId);
  if (existing) return Promise.resolve(existing);
  let p = loading.get(tripId);
  if (!p) {
    p = createRoom(tripId)
      .then((r) => { rooms.set(tripId, r); return r; })
      .finally(() => loading.delete(tripId));
    loading.set(tripId, p);
  }
  return p;
}

export const sendToTrip = (tripId, event, payload) => io?.to(roomName(tripId)).emit(event, payload);

/** Re-read destination + stops from the DB, recompute ETAs, tell connected clients. */
export async function syncTrip(tripId) {
  try {
    const plan = await loadPlan(tripId);
    const room = rooms.get(tripId);
    if (room) {
      room.engine.destination = plan.destination;
      room.engine.setStops(plan.stops);
      room.planner.refreshEtas(Date.now(), { force: true, reason: 'plan-changed' })
        .catch(logErr('eta refresh failed'));
    }
    io?.to(roomName(tripId)).emit('trip:plan', { tripId, destination: plan.destination, stops: plan.stops });
  } catch (e) {
    console.error('syncTrip failed:', e.message);
  }
}

function buildState(room, now) {
  const snap = room.engine.snapshot(now);
  const etas = room.planner.etaMap(now);
  snap.members = snap.members.map((m) => ({ ...m, eta: etas.get(m.userId) ?? null }));
  snap.groupEta = room.planner.groupEta(now);
  return snap;
}

function tick() {
  const now = Date.now();
  for (const [tripId, room] of rooms) {
    const name = roomName(tripId);
    if (!io.sockets.adapter.rooms.has(name)) { rooms.delete(tripId); continue; } // nobody connected
    room.engine.evaluate(now);
    room.planner.refreshEtas(now).catch(logErr('eta refresh failed'));
    io.to(name).emit('trip:state', buildState(room, now));
  }
}

export function attachRealtime(server, origin) {
  io = new Server(server, { cors: { origin } });

  io.use((socket, next) => {
    try {
      const p = verifyToken(socket.handshake.auth?.token);
      socket.data.user = { id: Number(p.sub), name: p.name };
      socket.data.trips = new Set();
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    socket.on('trip:join', async (payload, ack) => {
      try {
        const id = Number(payload?.tripId);
        if (!Number.isInteger(id)) return ack?.({ ok: false, error: 'bad trip id' });
        if (!(await tripModel.isMember(id, user.id))) return ack?.({ ok: false, error: 'not a member' });
        const room = await loadRoom(id);
        socket.join(roomName(id));
        socket.join(userRoom(id, user.id));
        socket.data.trips.add(id);
        return ack?.({ ok: true, state: buildState(room, Date.now()), primaryDetector: PRIMARY });
      } catch (e) {
        console.error('trip:join failed:', e.message);
        return ack?.({ ok: false, error: 'server error' });
      }
    });

    socket.on('trip:leave', (payload) => {
      const id = Number(payload?.tripId);
      socket.leave(roomName(id));
      socket.leave(userRoom(id, user.id));
      socket.data.trips.delete(id);
    });

    socket.on('location:update', (p, ack) => {
      const id = Number(p?.tripId);
      const room = rooms.get(id);
      if (!room || !socket.data.trips.has(id)) return ack?.({ ok: false, error: 'join the trip first' });
      if (!isLat(p.lat) || !isLng(p.lng)) return ack?.({ ok: false, error: 'bad coordinates' });

      const now = Date.now();
      const speed = num(p.speed);
      const accuracy = num(p.accuracy);
      room.engine.ingest(user.id, user.name, { lat: p.lat, lng: p.lng, speed, accuracy, ts: now });

      io.to(roomName(id)).emit('location:update', {
        userId: user.id, name: user.name, lat: p.lat, lng: p.lng,
        speed, heading: num(p.heading), accuracy, ts: now,
      });

      if (now - (room.lastWrite.get(user.id) ?? 0) >= SAMPLE_WRITE_MS) {
        room.lastWrite.set(user.id, now);
        telemetryModel.insertSample({ tripId: id, userId: user.id, lat: p.lat, lng: p.lng, speed, ts: now })
          .catch(logErr('sample insert failed'));
      }
      return ack?.({ ok: true, ts: now });
    });

    socket.on('regroup:request', async (p, ack) => {
      const id = Number(p?.tripId);
      const room = rooms.get(id);
      if (!room || !socket.data.trips.has(id)) return ack?.({ ok: false, error: 'join the trip first' });
      const behind = [...room.engine.members.values()]
        .filter((m) => m.flags[PRIMARY] && m.status === 'ok')
        .map((m) => m.userId);
      if (!behind.length) return ack?.({ ok: false, error: 'nobody is falling behind right now' });
      try {
        await room.planner.regroup(behind, { reason: 'requested' });
        return ack?.({ ok: true, count: behind.length });
      } catch (e) {
        logErr('regroup failed')(e);
        return ack?.({ ok: false, error: 'routing failed' });
      }
    });
  });

  setInterval(tick, TICK_MS).unref();
  return io;
}