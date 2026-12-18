import { Router } from 'express';

const PHOTON = process.env.GEOCODE_URL || 'https://photon.komoot.io/api';
const cache = new Map(); // tiny in-memory cache: repeated searches don't hit Photon again
const MAX_CACHE = 500;

const r = Router();

/** Server-side proxy for place search (Photon), so the browser never calls it directly (CORS / fair-use). */
r.get('/', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ features: [] });

    const u = new URL(PHOTON);
    u.searchParams.set('q', q.slice(0, 200));
    u.searchParams.set('limit', String(Math.min(Number(req.query.limit) || 6, 10)));
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
        u.searchParams.set('lat', String(lat));
        u.searchParams.set('lon', String(lon));
    }

    const key = u.toString();
    if (cache.has(key)) return res.json(cache.get(key));

    try {
        const upstream = await fetch(u, {
            headers: { Accept: 'application/json', 'User-Agent': 'ConvoyIQ/1.0' },
            signal: AbortSignal.timeout(8000),
        });
        if (!upstream.ok) return res.status(502).json({ error: 'Place search failed' });
        const data = await upstream.json();
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
        cache.set(key, data);
        res.json(data);
    } catch {
        res.status(502).json({ error: 'Place search unreachable' });
    }
});

export default r;