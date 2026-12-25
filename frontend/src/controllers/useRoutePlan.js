import { useEffect, useRef, useState } from 'react';
import { tripApi } from '../models/tripApi.js';
import { planKey } from '../utils/tripPlan.js';

/**
 * Live estimate for start -> stops -> destination. Recalculates (after a short pause) whenever a point is added,
 * removed or moved, so reordering the stops changes the times. Results are cached per order to save routing calls.
 * While recalculating, the previous result stays visible with loading = true.
 */
export function useRoutePlan(points, delayMs = 600) {
    const cache = useRef(new Map());
    const latest = useRef(points);
    latest.current = points;
    const [state, setState] = useState({ route: null, loading: false, error: '' });
    const key = points ? planKey(points) : '';

    useEffect(() => {
        if (!key) { setState({ route: null, loading: false, error: '' }); return undefined; }
        const hit = cache.current.get(key);
        if (hit) { setState({ route: hit, loading: false, error: '' }); return undefined; }
        let live = true;
        setState((s) => ({ ...s, loading: true, error: '' }));
        const timer = setTimeout(async () => {
            const [from, ...rest] = latest.current;
            try {
                const { route } = await tripApi.preview({ from: { lat: from.lat, lng: from.lng }, waypoints: rest.map((p) => ({ lat: p.lat, lng: p.lng })) });
                if (!live) return;
                if (route) cache.current.set(key, route);
                setState({ route: route || null, loading: false, error: route ? '' : 'No route found between these places.' });
            } catch (e) {
                if (live) setState({ route: null, loading: false, error: e.message || 'Could not calculate the route.' });
            }
        }, delayMs);
        return () => { live = false; clearTimeout(timer); };
    }, [key, delayMs]);

    return state;
}