import { useState } from 'react';
import { tripApi } from '../models/tripApi.js';
import { validateTripName } from '../utils/validate.js';
import { MAX_STOPS, moveItem, planPoints } from '../utils/tripPlan.js';
import { useRoutePlan } from './useRoutePlan.js';

/** One location request, started by the user's tap. Resolves to {lat,lng} or {error: 'denied' | 'unavailable'}. */
const getPosition = () => new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ error: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        (e) => resolve({ error: e.code === 1 ? 'denied' : 'unavailable' }),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
});
const LOC_MSG = {
    denied: 'Location access is blocked. Allow it for this site in your browser settings, or search for a starting place instead.',
    unavailable: 'We couldn’t find your location. Check that GPS is on, or search for a starting place instead.',
};

/** State + actions for the create-trip page: name, start (GPS or searched), ordered stops, destination, live estimate, then the result. */
export function useCreateTrip() {
    const [name, setName] = useState('');
    const [start, setStart] = useState(null);
    const [dest, setDest] = useState(null);
    const [stops, setStops] = useState([]);
    const [locating, setLocating] = useState(false);
    const [locErr, setLocErr] = useState('');
    const [nameSeen, setNameSeen] = useState(false); // the name is checked when you leave it
    const [tried, setTried] = useState(false); // everything else is checked only after you press Create
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [step, setStep] = useState('');
    const [ready, setReady] = useState(null);
    const plan = useRoutePlan(planPoints(start, stops, dest));
    const nameErr = nameSeen || tried ? validateTripName(name) : '';
    const startErr = tried && !start ? 'Choose a starting point' : '';
    const destErr = tried && !dest ? 'Choose a destination' : '';

    const locate = async () => {
        setLocating(true); setLocErr('');
        const p = await getPosition();
        setLocating(false);
        if (p.error) setLocErr(LOC_MSG[p.error]);
        else setStart({ lat: p.lat, lng: p.lng, name: 'My location', short: 'My location', gps: true });
    };

    const create = async (e) => {
        e.preventDefault();
        setTried(true);
        if (validateTripName(name) || !start || !dest) return;
        setBusy(true); setErr('');
        try {
            setStep('Creating your trip…');
            const trip = await tripApi.create(name.trim(), { lat: dest.lat, lng: dest.lng, name: dest.short });
            const saved = []; const failed = [];
            if (stops.length) setStep('Adding your stops…');
            for (const s of stops) {
                try { await tripApi.addStop(trip.id, { name: s.short, lat: s.lat, lng: s.lng }); saved.push(s); } catch { failed.push(s.short); }
            }
            let route = failed.length === 0 && !plan.loading ? plan.route : null; // reuse the estimate the user already saw
            if (!route) {
                setStep('Planning the best route…');
                try { route = (await tripApi.preview({ from: { lat: start.lat, lng: start.lng }, waypoints: [...saved, dest].map((p) => ({ lat: p.lat, lng: p.lng })) })).route; } catch { /* the trip exists; the overview just has no line */ }
            }
            setReady({ trip: { id: trip.id, code: trip.code, name: name.trim() }, route, start, stops: saved, dest, failed });
        } catch (ex) { setErr(ex.message || 'Could not create the trip'); } finally { setBusy(false); setStep(''); }
    };

    return {
        name, setName, start, setStart, dest, setDest, stops, nameErr, startErr, destErr, seeName: () => setNameSeen(true), err, busy, step, ready, create,
        locate, locating, locErr, plan,
        addStop: (s) => setStops((a) => (a.length >= MAX_STOPS ? a : [...a, s])),
        removeStop: (i) => setStops((a) => a.filter((_, k) => k !== i)),
        moveStop: (i, d) => setStops((a) => moveItem(a, i, d)),
    };
}