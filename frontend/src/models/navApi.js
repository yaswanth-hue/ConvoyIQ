import { buildRoute } from '../utils/nav.js';
import { api } from './apiClient.js';

// Routing for the navigation view. Default: public OSRM demo server (free, no key, fair-use limits, car profile).
// Set VITE_OSRM_URL to point at your own OSRM for heavy use.
const OSRM = import.meta.env.VITE_OSRM_URL || 'https://router.project-osrm.org';

/** points = [{lat,lng,name}], first is the origin. One road route through all of them, with turn-by-turn steps. */
export async function fetchRoute(points, { signal } = {}) {
    const path = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    let res;
    try {
        res = await fetch(`${OSRM}/route/v1/driving/${path}?overview=full&geometries=geojson&steps=true`, {
            signal: signal ?? AbortSignal.timeout(12000),
        });
    } catch {
        throw new Error('Could not reach the routing service. Check your connection.');
    }
    if (!res.ok) throw new Error(`Routing service error (${res.status}).`);
    const j = await res.json().catch(() => ({}));
    if (j.code !== 'Ok' || !j.routes?.[0]) {
        throw new Error(j.code === 'NoRoute' ? 'No drivable route found between these points.' : 'Could not find a route.');
    }
    return buildRoute(j.routes[0], points.slice(1));
}

/** Live-traffic time for the same trip, from the backend (the TomTom key stays server side). null = unavailable. */
export async function fetchTrafficEta(tripId, from, waypoints) {
    const body = { from: { lat: from.lat, lng: from.lng }, waypoints: waypoints.map((w) => ({ lat: w.lat, lng: w.lng })) };
    const r = await api(`/trips/${tripId}/nav-eta`, { method: 'POST', body });
    return r.available ? r : null;
}