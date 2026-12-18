import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchRoute, fetchTrafficEta } from '../models/navApi.js';
import { guidance, snapToRoute } from '../utils/nav.js';

const OFF_ROUTE_M = 60;       // farther than this from the line = off route
const MIN_REFETCH_MS = 8000;  // never re-route more often than this
const TRAFFIC_REFRESH_MS = 300000; // live-traffic check every 5 min (the free TomTom allowance is shared with the member ETAs)
const TRAFFIC_MIN_GAP_MS = 60000;

/**
 * Route from my position through the remaining stops to the destination, plus live guidance.
 * Re-routes when the plan changes (stop added/removed, destination changed) or when I leave the line.
 *   pos = { lat, lng } | null,  stops = [{ lat, lng, name }] (remaining, in order),  destination = { lat, lng, name } | null
 */
export function useNavigation({ enabled, pos, stops, destination, arrived, tripId }) {
    const [route, setRoute] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [factor, setFactor] = useState(null); // live traffic time / OSRM time, null = no live data
    const posRef = useRef(pos);
    posRef.current = pos;
    const reqId = useRef(0);
    const last = useRef({ at: 0 });
    const offCount = useRef(0);

    const waypoints = useMemo(() => [
        ...stops.map((s) => ({ lat: s.lat, lng: s.lng, name: s.name })),
        ...(destination ? [{ lat: destination.lat, lng: destination.lng, name: destination.name || 'Destination' }] : []),
    ], [stops, destination]);
    const sig = JSON.stringify(waypoints.map((w) => [w.lat.toFixed(5), w.lng.toFixed(5)]));
    const wpRef = useRef(waypoints);
    wpRef.current = waypoints;
    const noTarget = waypoints.length === 0;
    const hasPos = !!pos;

    const load = useCallback(async () => {
        const p = posRef.current;
        if (!p || !wpRef.current.length) return;
        const id = ++reqId.current;
        last.current.at = Date.now();
        setLoading(true);
        setError('');
        try {
            const r = await fetchRoute([{ lat: p.lat, lng: p.lng, name: 'You' }, ...wpRef.current]);
            if (id === reqId.current) setRoute(r);
        } catch (e) {
            if (id === reqId.current) setError(e.message);
        } finally {
            if (id === reqId.current) setLoading(false);
        }
    }, []);

    // (re)build when navigation turns on, the first GPS fix arrives, or the plan changes
    useEffect(() => {
        if (!enabled || arrived || noTarget) {
            reqId.current += 1;
            setRoute(null);
            setFactor(null);
            setLoading(false);
            setError(enabled && noTarget ? 'Set a destination first.' : '');
            return;
        }
        if (hasPos) load();
    }, [enabled, arrived, noTarget, hasPos, sig, load]);

    const routeRef = useRef(null);
    routeRef.current = route;
    const trafficAt = useRef(0);
    const loadTraffic = useCallback(async () => {
        const p = posRef.current;
        const r = routeRef.current;
        if (!tripId || !p || !r || !wpRef.current.length || Date.now() - trafficAt.current < TRAFFIC_MIN_GAP_MS) return;
        trafficAt.current = Date.now();
        try {
            const osrmLeftS = guidance(r, snapToRoute(r, p.lat, p.lng)).remainingS;
            const t = await fetchTrafficEta(tripId, p, wpRef.current);
            if (t && osrmLeftS > 60) setFactor(Math.min(4, Math.max(0.5, t.durationS / osrmLeftS)));
        } catch { /* keep the last factor; the OSRM time stays as the fallback */ }
    }, [tripId]);

    // live traffic: once the route exists, then every few minutes while navigating
    const hasRoute = !!route;
    useEffect(() => {
        if (!hasRoute) return undefined;
        loadTraffic();
        const t = setInterval(loadTraffic, TRAFFIC_REFRESH_MS);
        return () => clearInterval(t);
    }, [hasRoute, loadTraffic]);

    const snap = useMemo(() => (route && pos ? snapToRoute(route, pos.lat, pos.lng) : null), [route, pos]);
    const timed = useMemo(() => (route && factor ? { ...route, durationS: route.durationS * factor } : route), [route, factor]);
    const guide = useMemo(() => (snap ? { ...guidance(timed, snap), live: !!factor } : null), [timed, snap, factor]);

    // off-route: two fixes in a row beyond the threshold -> ask for a new route from where I am
    useEffect(() => {
        if (!snap) { offCount.current = 0; return; }
        if (snap.offM > OFF_ROUTE_M) {
            offCount.current += 1;
            if (offCount.current >= 2 && Date.now() - last.current.at > MIN_REFETCH_MS) { offCount.current = 0; load(); }
        } else offCount.current = 0;
    }, [snap, load]);

    return { route, guide, ahead: guide?.ahead ?? null, loading, rerouting: loading && !!route, error, retry: load };
}