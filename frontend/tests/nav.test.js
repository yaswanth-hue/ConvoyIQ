import { arrowFor, buildRoute, describeStep, distanceM, guidance, snapToRoute } from '../src/utils/nav.js';
import { parsePhoton } from '../src/utils/places.js';

let bad = 0;
const check = (label, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `  ${extra}`}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---- a straight 2 km road heading east with a left turn at 1 km, one stop at 1 km and the destination at the end ----
const LAT = 17.4;
const lngAt = (m) => 78.4 + m / (111320 * Math.cos((LAT * Math.PI) / 180));
const coords = [0, 500, 1000, 1500, 2000].map((m) => [lngAt(m), LAT]);
const osrm = {
    distance: 2000,
    duration: 200,
    geometry: { coordinates: coords },
    legs: [
        {
            steps: [
                { distance: 1000, duration: 100, name: 'Main Road', maneuver: { type: 'depart', bearing_after: 90, location: coords[0] } },
                { distance: 0, duration: 0, name: 'Main Road', maneuver: { type: 'arrive', location: coords[2] } },
            ]
        },
        {
            steps: [
                { distance: 1000, duration: 100, name: 'Main Road', maneuver: { type: 'depart', bearing_after: 90, location: coords[2] } },
                { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: coords[4] } },
            ]
        },
    ],
};
const route = buildRoute(osrm, [{ name: 'Tea stop' }, { name: 'Gachibowli' }]);

check('geometry length scaled to OSRM distance', near(route.scale * route.cum[4], 2000, 0.01));
const at = (m, off = 0) => snapToRoute(route, LAT + off / 110540, lngAt(m));
check('snap: on the line at 500 m', near(at(500).along, 500, 3) && at(500).offM < 1, JSON.stringify(at(500)));
check('snap: 40 m beside the line reports ~40 m off', near(at(500, 40).offM, 40, 2), String(at(500, 40).offM));

const g0 = guidance(route, at(0));
check('start: next is "Arrive at Tea stop" in ~1 km', g0.instruction === 'Arrive at Tea stop' && near(g0.distToNextM, 1000, 5), JSON.stringify(g0));
check('start: remaining is the whole route', near(g0.remainingM, 2000, 5) && near(g0.remainingS, 200, 1));
const g1 = guidance(route, at(1500));
check('after the stop: next is the destination', g1.instruction === 'Arrive at Gachibowli' && near(g1.distToNextM, 500, 5), g1.instruction);
check('remaining time shrinks with distance', near(g1.remainingS, 50, 1), String(g1.remainingS));
check('ahead line starts at my snapped point and drops the part behind', g1.ahead.length === 3 && near(g1.ahead[0][0], lngAt(1500), 1e-6), String(g1.ahead.length));
check('arrival detected within 25 m of the end', guidance(route, at(1990)).arrivedEnd && !guidance(route, at(1500)).arrivedEnd);

// ---- instruction wording ----
const t = (type, modifier, extra = {}) => describeStep({ type, modifier, name: '', ...extra }, 'Home');
check('turn left onto a road', describeStep({ type: 'turn', modifier: 'left', name: 'Outer Ring Road' }) === 'Turn left onto Outer Ring Road');
check('slight right', t('turn', 'slight right') === 'Bear right');
check('straight keeps the road name', describeStep({ type: 'continue', modifier: 'straight', name: 'NH44' }) === 'Continue straight on NH44');
check('depart heading', describeStep({ type: 'depart', bearing: 92, name: 'Main Road' }) === 'Head east on Main Road');
check('roundabout exit', t('roundabout', 'right', { exit: 2, name: 'Mall Rd' }).startsWith('At the roundabout, take exit 2'));
check('fork side', t('fork', 'slight left') === 'Keep left at the fork');
check('arrive names the stop', t('arrive') === 'Arrive at Home');
check('arrows', arrowFor({ type: 'turn', modifier: 'left' }) === '←' && arrowFor({ type: 'arrive' }) === '⚑');
check('haversine ~111 km per degree', near(distanceM(0, 0, 1, 0), 111195, 200));

// ---- place search parsing (Photon) ----
const features = [
    { geometry: { coordinates: [78.3489, 17.4401] }, properties: { osm_type: 'N', osm_id: 1, name: 'Gachibowli', district: 'Serilingampalle', city: 'Hyderabad', state: 'Telangana', country: 'India' } },
    { geometry: { coordinates: [78.3489, 17.4401] }, properties: { osm_type: 'N', osm_id: 1, name: 'Gachibowli', city: 'Hyderabad' } },
    { geometry: { coordinates: [78.4, 17.4] }, properties: { osm_type: 'W', osm_id: 2, street: 'Road No. 36', housenumber: '8', city: 'Hyderabad', country: 'India' } },
    { geometry: { coordinates: [] }, properties: { name: 'Broken' } },
    { geometry: { coordinates: [77.6, 12.9] }, properties: { osm_type: 'R', osm_id: 3, name: 'Bengaluru', state: 'Karnataka', country: 'India' } },
];
const places = parsePhoton(features);
check('place search: drops broken rows and duplicates', places.length === 3, String(places.length));
check('place search: lat/lng are in the right order', places[0].lat === 17.4401 && places[0].lng === 78.3489);
check('place search: title, subtitle and stored name', places[0].name === 'Gachibowli' && places[0].detail === 'Serilingampalle, Hyderabad, Telangana, India' && places[0].short === 'Gachibowli, Serilingampalle', JSON.stringify(places[0]));
check('place search: address-only result gets a street title', places[1].name === '8 Road No. 36' && places[1].detail === 'Hyderabad, India', JSON.stringify(places[1]));
check('place search: city result has no repeated name', places[2].detail === 'Karnataka, India' && places[2].short === 'Bengaluru, Karnataka', JSON.stringify(places[2]));

process.exit(bad ? 1 : 0);