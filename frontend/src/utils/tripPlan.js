// Small helpers for planning a trip on the create page.
export const MAX_STOPS = 8;

/** Returns a copy of arr with the item at i moved one place up (dir -1) or down (dir 1). */
export function moveItem(arr, i, dir) {
    const j = i + dir;
    if (j < 0 || j >= arr.length) return arr;
    const a = [...arr];
    [a[i], a[j]] = [a[j], a[i]];
    return a;
}

export const arriveAt = (durationS, now = Date.now()) =>
    new Date(now + durationS * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * The two ETA cards for a route that starts at the traveller: next stop and final destination.
 * route.legs[i] is point i to i+1. Without a start point there is no ETA, so returns [].
 * With no intermediate stops the next stop is the destination, so only one card is returned.
 */
export function etaCards(route, stops, dest, hasStart) {
    if (!route || !hasStart || !route.legs?.length) return [];
    const last = { key: 'dest', label: 'Final destination', place: dest.short, durationS: route.durationS, distanceM: route.distanceM };
    if (!stops.length) return [last];
    return [{ key: 'next', label: 'Next stop', place: stops[0].short, durationS: route.legs[0].durationS, distanceM: route.legs[0].distanceM }, last];
}

/** [start, ...stops, destination], or null until both ends are chosen. The order is the order of travel. */
export const planPoints = (start, stops, dest) => (start && dest ? [start, ...stops, dest] : null);
export const planKey = (pts) => pts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');