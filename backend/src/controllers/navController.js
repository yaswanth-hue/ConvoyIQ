import { isLat, isLng } from '../utils/validators.js';
import { trafficEta } from '../services/routing.js';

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
};