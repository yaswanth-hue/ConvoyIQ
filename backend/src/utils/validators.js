export const isLat = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
export const isLng = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const str = (v) => (typeof v === 'string' ? v : '');

/** null/undefined -> cleared destination; invalid -> undefined; valid -> {lat,lng,name}. */
export function parseDestination(d) {
  if (d == null) return { lat: null, lng: null, name: null };
  if (!isLat(d.lat) || !isLng(d.lng)) return undefined;
  return { lat: d.lat, lng: d.lng, name: typeof d.name === 'string' ? d.name.slice(0, 200) : null };
}
