// Pure route/guidance helpers (no DOM, no network) so they can be unit-tested with plain node.

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;

export function distanceM(lat1, lng1, lat2, lng2) {
    const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
        + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

/** Compass bearing in degrees (0 = north) from a to b ({lat,lng}). */
export function bearingDeg(a, b) {
    const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
    const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const compass = (b) => DIRS[Math.round((((b % 360) + 360) % 360) / 45) % 8];
const side = (mod) => (/left/.test(mod || '') ? 'left' : /right/.test(mod || '') ? 'right' : '');
const MOD_TEXT = {
    uturn: 'Make a U-turn', 'sharp left': 'Turn sharp left', left: 'Turn left', 'slight left': 'Bear left',
    straight: 'Continue straight', 'slight right': 'Bear right', right: 'Turn right', 'sharp right': 'Turn sharp right',
};
const MOD_ARROW = {
    uturn: '↶', 'sharp left': '↙', left: '←', 'slight left': '↖', straight: '↑', 'slight right': '↗', right: '→', 'sharp right': '↘',
};

/** One OSRM maneuver as a sentence, e.g. "Turn left onto Outer Ring Road". */
export function describeStep(step, waypointName) {
    const { type, modifier, name, exit } = step;
    const onto = name ? ` onto ${name}` : '';
    const sd = side(modifier);
    switch (type) {
        case 'depart': return `Head ${step.bearing != null ? compass(step.bearing) : 'out'}${name ? ` on ${name}` : ''}`;
        case 'arrive': return `Arrive at ${waypointName || 'your destination'}`;
        case 'roundabout':
        case 'rotary': return exit ? `At the roundabout, take exit ${exit}${onto}` : `Enter the roundabout${onto}`;
        case 'roundabout turn': return `${MOD_TEXT[modifier] ?? 'Turn'} at the roundabout${onto}`;
        case 'exit roundabout':
        case 'exit rotary': return `Exit the roundabout${onto}`;
        case 'fork': return `Keep ${sd || 'straight'} at the fork${onto}`;
        case 'merge': return `Merge${sd ? ` ${sd}` : ''}${onto}`;
        case 'on ramp': return `Take the ramp${sd ? ` on the ${sd}` : ''}${onto}`;
        case 'off ramp': return `Take the exit${sd ? ` on the ${sd}` : ''}${onto}`;
        case 'end of road': return `At the end of the road, ${(MOD_TEXT[modifier] ?? 'turn').replace(/^./, (c) => c.toLowerCase())}${onto}`;
        default:
            if (!modifier || modifier === 'straight') return `Continue straight${name ? ` on ${name}` : ''}`;
            return `${MOD_TEXT[modifier] ?? 'Continue'}${onto}`;
    }
}

export function arrowFor(step) {
    if (step.type === 'arrive') return '⚑';
    if (/roundabout|rotary/.test(step.type)) return '⟳';
    if (step.type === 'depart') return '↑';
    return MOD_ARROW[step.modifier] ?? '↑';
}

/**
 * OSRM route (steps=true, geometries=geojson) -> what the navigation view needs.
 * waypoints = the points after the origin, in order (stops, then destination); leg i ends at waypoints[i].
 */
export function buildRoute(r, waypoints = []) {
    const coords = r.geometry.coordinates;
    const cum = [0];
    for (let i = 1; i < coords.length; i++) {
        cum[i] = cum[i - 1] + distanceM(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
    }
    const geomM = cum[cum.length - 1];
    const scale = geomM > 0 && r.distance > 0 ? r.distance / geomM : 1; // geometry meters -> OSRM meters
    const steps = [];
    let acc = 0;
    r.legs.forEach((leg, li) => leg.steps.forEach((s) => {
        steps.push({
            leg: li,
            startM: acc,
            distanceM: s.distance,
            name: s.name || '',
            type: s.maneuver.type,
            modifier: s.maneuver.modifier ?? null,
            exit: s.maneuver.exit ?? null,
            bearing: s.maneuver.bearing_after ?? null,
        });
        acc += s.distance;
    }));
    return { coords, cum, scale, steps, distanceM: r.distance, durationS: r.duration, waypoints };
}

/** Nearest point of the route to (lat,lng): { along (m), offM, idx, point:[lng,lat] }. */
export function snapToRoute(route, lat, lng) {
    const { coords, cum } = route;
    if (coords.length < 2) return { along: 0, offM: 0, idx: 0, point: coords[0] ?? [lng, lat] };
    const kx = 111320 * Math.cos(rad(lat));
    const ky = 110540;
    let best = { offM: Infinity, idx: 0, along: 0, point: coords[0] };
    for (let i = 0; i < coords.length - 1; i++) {
        const ax = (coords[i][0] - lng) * kx;
        const ay = (coords[i][1] - lat) * ky;
        const dx = (coords[i + 1][0] - coords[i][0]) * kx;
        const dy = (coords[i + 1][1] - coords[i][1]) * ky;
        const len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < best.offM) {
            best = {
                offM: d,
                idx: i,
                along: cum[i] + t * (cum[i + 1] - cum[i]),
                point: [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t],
            };
        }
    }
    return { ...best, along: best.along * route.scale };
}

/** What to show right now: next maneuver, distance to it, what is left, and the part of the line still ahead. */
export function guidance(route, snap) {
    const progressM = Math.min(snap.along, route.distanceM);
    const remainingM = Math.max(0, route.distanceM - progressM);
    const remainingS = route.distanceM > 0 ? route.durationS * (remainingM / route.distanceM) : 0;
    const { steps } = route;
    let cur = 0;
    for (let i = 0; i < steps.length; i++) { if (steps[i].startM <= progressM) cur = i; else break; }
    const next = steps[cur + 1] ?? null;
    const lastWp = route.waypoints[route.waypoints.length - 1]?.name;
    return {
        progressM,
        remainingM,
        remainingS,
        instruction: next ? describeStep(next, route.waypoints[next.leg]?.name) : `Arrive at ${lastWp || 'your destination'}`,
        arrow: next ? arrowFor(next) : '⚑',
        distToNextM: next ? Math.max(0, next.startM - progressM) : remainingM,
        road: steps[cur]?.name || '',
        offM: snap.offM,
        arrivedEnd: remainingM < 25,
        ahead: [snap.point, ...route.coords.slice(snap.idx + 1)],
    };
}