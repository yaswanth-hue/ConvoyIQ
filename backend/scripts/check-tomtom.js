#!/usr/bin/env node
/**
 * Checks that live-traffic routing works with the key in backend/.env.   Run:  npm run check:tomtom
 * 1. calls TomTom directly   2. calls the app's own route()   3. calls the navigation helper trafficEta()
 * The key is never printed. Exit code 0 = all passed, 1 = something failed.
 */
import { env } from '../src/config/env.js';
import { route, trafficEta } from '../src/services/routing.js';

const A = { lat: 17.4401, lng: 78.3489 }, B = { lat: 17.385, lng: 78.4867 }, C = { lat: 17.4399, lng: 78.4983 }; // Hyderabad
const min = (s) => `${(s / 60).toFixed(1)} min`;
let failed = 0;
const pass = (m) => console.log(`PASS  ${m}`);
const fail = (m) => { failed++; console.log(`FAIL  ${m}`); };

if (!env.tomtomKey) { fail('TOMTOM_API_KEY is empty. Put it in backend/.env (no quotes) and run this from the backend folder.'); process.exit(1); }
pass(`key loaded (${env.tomtomKey.length} characters${env.tomtomKey.length === 32 ? ', the usual length' : ', TomTom keys are normally 32, so check for a typo or extra spaces'})`);

// 1. direct call
try {
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${A.lat},${A.lng}:${B.lat},${B.lng}/json?traffic=true&travelMode=car&computeTravelTimeFor=all&key=${encodeURIComponent(env.tomtomKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (res.status === 200) {
        const s = (await res.json()).routes?.[0]?.summary;
        if (!s) fail('TomTom answered 200 but without a route summary');
        else {
            pass(`TomTom reachable and the key is accepted (HTTP 200): ${(s.lengthInMeters / 1000).toFixed(1)} km`);
            const slow = s.travelTimeInSeconds - (s.noTrafficTravelTimeInSeconds ?? s.travelTimeInSeconds);
            console.log(`      with live traffic ${min(s.travelTimeInSeconds)}, free-flow (no traffic) ${min(s.noTrafficTravelTimeInSeconds ?? NaN)}: traffic adds ${min(slow)}`
                + (s.trafficDelayInSeconds > 0 ? `, of which reported incidents ${min(s.trafficDelayInSeconds)}` : ''));
            if (slow < 60) console.log('      (little or no extra time: the roads are clear right now; try again at rush hour)');
        }
    } else if (res.status === 401 || res.status === 403) fail(`HTTP ${res.status}: the key is wrong, the Routing API is not enabled for it, or the free allowance is used up. Check MyTomTom > Keys and Analytics.`);
    else if (res.status === 429) fail('HTTP 429: too many requests, wait a minute and retry.');
    else fail(`HTTP ${res.status} from TomTom`);
} catch (e) {
    fail(`cannot reach api.tomtom.com (${e.cause?.code ?? e.name}). Check your internet, firewall or proxy.`);
}

// 2. the app's own routing path
const r = await route(A, B);
if (r.source === 'tomtom') pass(`app routing uses TomTom: ${min(r.durationS)}, ${(r.distanceM / 1000).toFixed(1)} km`);
else fail(`app routing fell back to '${r.source}'. Look above for the reason, or for a "TomTom ..." warning line in this output.`);

// 3. navigation helper (route through a stop)
const t = await trafficEta([A, C, B]);
if (t) pass(`navigation live-traffic time works: ${min(t.durationS)} through one stop`);
else fail('navigation live-traffic helper returned nothing (TomTom unavailable or daily cap reached)');

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed: live traffic is working.');
process.exit(failed ? 1 : 0);