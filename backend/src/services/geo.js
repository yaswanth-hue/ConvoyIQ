const R = 6371000; // Earth radius, metres
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in metres between {lat,lng} points. */
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Point `frac` (0..1) of the way along a [[lng,lat],...] polyline, measured by length.
 * Returns { point: {lat,lng}, coords } where coords is the polyline cut at that point.
 */
export function pointAlong(coords, frac) {
  const first = { lat: coords[0][1], lng: coords[0][0] };
  if (coords.length < 2) return { point: first, coords: [coords[0]] };
  const seg = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const d = haversine({ lat: coords[i - 1][1], lng: coords[i - 1][0] }, { lat: coords[i][1], lng: coords[i][0] });
    seg.push(d);
    total += d;
  }
  if (total === 0) return { point: first, coords: [coords[0]] };
  let left = Math.min(1, Math.max(0, frac)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? Math.min(1, left / seg[i]) : 0;
      const lng = coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t;
      const lat = coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t;
      return { point: { lat, lng }, coords: [...coords.slice(0, i + 1), [lng, lat]] };
    }
    left -= seg[i];
  }
  return { point: first, coords: [coords[0]] };
}