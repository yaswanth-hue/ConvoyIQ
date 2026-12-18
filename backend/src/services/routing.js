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

/** Live-traffic route, or null so the caller falls back to OSRM. */
async function tomtomRoute(via) {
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
    const r = (await res.json()).routes?.[0];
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
  } catch (e) {
    tomtomDownUntil = Date.now() + 60_000;
    console.warn('TomTom unavailable, using OSRM for 60 s:', e.name); // not e.message: keep the key out of logs
    return null;
  }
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