import { haversine } from './geo.js';
import { env } from '../config/env.js';

/**
 * Routing provider. With TOMTOM_API_KEY set, routes come from TomTom with live traffic.
 * Otherwise, or when TomTom fails or the daily cap is used up, OSRM is used (public demo
 * server by default; set OSRM_URL to self-host). OSRM has no live traffic.
 *
 * Returns { durationS, distanceM, coordinates: [[lng,lat],...], source }
 * source = 'tomtom' (live traffic) | 'osrm' (free-flow road route) | 'estimate' (straight line).
 * In the evaluation, report 'tomtom' and 'osrm' separately and ignore 'estimate'.
 */
const BASE = env.osrmUrl;
const DETOUR = 1.3;        // straight-line -> road distance factor for the fallback
const FALLBACK_MPS = 11.1; // ~40 km/h
let downUntil = 0;
let tomtomDownUntil = 0;
let quota = { day: '', used: 0 }; // in memory, so a restart resets the count
const MAX_POINTS = 400;

/** Raw TomTom route (live traffic) through the points, or null so the caller falls back to OSRM. */
async function tomtomCall(via) {
  if (!env.tomtomKey || Date.now() < tomtomDownUntil) return null;
  const day = new Date().toISOString().slice(0, 10);
  if (quota.day !== day) quota = { day, used: 0 };
  if (quota.used >= env.tomtomDailyLimit) return null;
  quota.used++;
  try {
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${via.map((p) => `${p.lat},${p.lng}`).join(':')}/json`
      + `?traffic=true&travelMode=car&key=${encodeURIComponent(env.tomtomKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (res.status === 400) return null; // this pair of points can't be routed; not an outage
    if (!res.ok) {
      // 403 = bad key or allowance used up, so back off longer than for a rate limit or server error
      tomtomDownUntil = Date.now() + (res.status === 403 ? 600_000 : 60_000);
      console.warn(`TomTom HTTP ${res.status}, using OSRM for now`);
      return null;
    }
    return (await res.json()).routes?.[0] ?? null;
  } catch (e) {
    tomtomDownUntil = Date.now() + 60_000;
    console.warn('TomTom unavailable, using OSRM for 60 s:', e.name); // not e.message: keep the key out of logs
    return null;
  }
}

async function tomtomRoute(via) {
  const r = await tomtomCall(via);
  const points = r?.legs?.flatMap((l) => l.points) ?? [];
  if (points.length < 2) return null;
  const step = Math.ceil(points.length / MAX_POINTS);
  return {
    durationS: r.summary.travelTimeInSeconds,
    distanceM: r.summary.lengthInMeters,
    trafficDelayS: r.summary.trafficDelayInSeconds ?? 0,
    coordinates: points.filter((_, i) => i % step === 0 || i === points.length - 1)
      .map((p) => [p.longitude, p.latitude]),
    source: 'tomtom',
  };
}

function estimate(from, to) {
  const distanceM = haversine(from, to) * DETOUR;
  return {
    durationS: (distanceM / FALLBACK_MPS) * env.etaFactor,
    distanceM,
    coordinates: [[from.lng, from.lat], [to.lng, to.lat]],
    source: 'estimate',
  };
}

export async function route(from, to) {
  const live = await tomtomRoute([from, to]);
  if (live) return live;
  if (Date.now() >= downUntil) {
    try {
      const url = `${BASE}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
      const j = await res.json();
      const r = j.routes?.[0];
      if (j.code === 'Ok' && r) {
        return { durationS: r.duration * env.etaFactor, distanceM: r.distance, coordinates: r.geometry.coordinates, source: 'osrm' };
      }
      // e.g. NoRoute: points not near a road. Not an outage, just use the estimate.
    } catch (e) {
      console.warn('routing unavailable, using estimates for 60 s:', e.message);
      downUntil = Date.now() + 60_000;
    }
  }
  return estimate(from, to);
}

/**
 * Live-traffic total for a route through several points (start, stops..., destination).
 * Returns { durationS, distanceM, trafficDelayS } or null when TomTom is off, capped or failing.
 * Navigation uses it only to scale OSRM's turn-by-turn time.
 */
export async function trafficEta(points) {
  const r = await tomtomRoute(points);
  return r && { durationS: r.durationS, distanceM: r.distanceM, trafficDelayS: r.trafficDelayS };
}

const decimate = (pts) => { const step = Math.ceil(pts.length / MAX_POINTS); return pts.filter((_, i) => i % step === 0 || i === pts.length - 1); };

/**
 * One road route through several points in order (start, stops..., destination).
 * Returns { source, durationS, distanceM, legs: [{ durationS, distanceM }], coordinates } where legs[i] is point i to i+1.
 * Order of preference: TomTom with live traffic, OSRM (no traffic), straight-line estimate.
 */
export async function routeVia(points) {
  const r = await tomtomCall(points);
  if (r?.legs?.length === points.length - 1 && r.legs.every((l) => l.summary && l.points?.length)) {
    return {
      source: 'tomtom',
      durationS: r.summary.travelTimeInSeconds,
      distanceM: r.summary.lengthInMeters,
      legs: r.legs.map((l) => ({ durationS: l.summary.travelTimeInSeconds, distanceM: l.summary.lengthInMeters })),
      coordinates: decimate(r.legs.flatMap((l) => l.points).map((p) => [p.longitude, p.latitude])),
    };
  }
  if (Date.now() >= downUntil) {
    try {
      const url = `${BASE}/route/v1/driving/${points.map((p) => `${p.lng},${p.lat}`).join(';')}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
      const j = await res.json();
      const o = j.routes?.[0];
      if (j.code === 'Ok' && o?.legs?.length === points.length - 1) {
        return {
          source: 'osrm',
          durationS: o.duration * env.etaFactor,
          distanceM: o.distance,
          legs: o.legs.map((l) => ({ durationS: l.duration * env.etaFactor, distanceM: l.distance })),
          coordinates: decimate(o.geometry.coordinates),
        };
      }
    } catch (e) {
      console.warn('routing unavailable, using estimates for 60 s:', e.message);
      downUntil = Date.now() + 60_000;
    }
  }
  const legs = points.slice(1).map((p, i) => {
    const d = haversine(points[i], p) * DETOUR;
    return { durationS: (d / FALLBACK_MPS) * env.etaFactor, distanceM: d };
  });
  return {
    source: 'estimate',
    durationS: legs.reduce((a, l) => a + l.durationS, 0),
    distanceM: legs.reduce((a, l) => a + l.distanceM, 0),
    legs,
    coordinates: points.map((p) => [p.lng, p.lat]),
  };
}