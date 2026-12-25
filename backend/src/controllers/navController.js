import { isLat, isLng } from '../utils/validators.js';
import { routeVia, trafficEta } from '../services/routing.js';

const okPoint = (p) => p && isLat(p.lat) && isLng(p.lng);

export const navController = {
    /** Live-traffic time for the navigation screen: from my position through the remaining waypoints. */
    async eta(req, res) {
        const { from, waypoints } = req.body ?? {};
        if (!okPoint(from) || !Array.isArray(waypoints) || waypoints.length < 1 || waypoints.length > 10 || !waypoints.every(okPoint)) {
            return res.status(400).json({ error: 'Need a start point and 1-10 waypoints with valid coordinates' });
        }
        const pick = (p) => ({ lat: p.lat, lng: p.lng });
        const t = await trafficEta([pick(from), ...waypoints.map(pick)]);
        return res.json(t ? { available: true, ...t } : { available: false });
    },

    /** Route preview for the create-trip screen (no trip needed yet): optional start, then 1-10 waypoints (stops, then the destination). */
    async preview(req, res) {
        const { from, waypoints } = req.body ?? {};
        if ((from != null && !okPoint(from)) || !Array.isArray(waypoints) || waypoints.length < 1 || waypoints.length > 10 || !waypoints.every(okPoint)) {
            return res.status(400).json({ error: 'Need 1-10 waypoints with valid coordinates (and a valid start, if given)' });
        }
        const pick = (p) => ({ lat: p.lat, lng: p.lng });
        const points = [...(from ? [pick(from)] : []), ...waypoints.map(pick)];
        if (points.length < 2) return res.json({ route: null }); // nothing to route yet (no start and a single point)
        return res.json({ route: await routeVia(points) });
    },
};