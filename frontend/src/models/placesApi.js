import { parsePhoton } from '../utils/places.js';

// Place search for search-as-you-type. Photon (photon.komoot.io) is built for autocomplete on OpenStreetMap
// data, free and keyless. (Nominatim's usage policy forbids autocomplete, so it is not used here.)
// The public instance is fair-use only: set VITE_GEOCODE_URL to a self-hosted Photon or a paid provider
// with the same response shape for heavy use.
// When VITE_API_URL is set (deployed), search goes through our own backend proxy to avoid CORS/blocking.
const API = import.meta.env.VITE_API_URL;
const BASE = import.meta.env.VITE_GEOCODE_URL
  || (API ? `${API.replace(/\/$/, '')}/api/geocode` : 'https://photon.komoot.io/api');

// Optional default bias for results, e.g. VITE_SEARCH_BIAS=17.385,78.4867 (lat,lng)
const envBias = (() => {
  const [lat, lng] = String(import.meta.env.VITE_SEARCH_BIAS || '').split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
})();

/** bias = { lat, lng } makes nearby places rank first. Throws Error(message) on failure. */
export async function searchPlaces(q, { bias, signal, limit = 6 } = {}) {
  const u = new URL(BASE);
  u.searchParams.set('q', q);
  u.searchParams.set('limit', String(limit));
  const b = bias ?? envBias;
  if (b) { u.searchParams.set('lat', b.lat.toFixed(4)); u.searchParams.set('lon', b.lng.toFixed(4)); }
  let res;
  try {
    res = await fetch(u, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Place search is unreachable. Check your connection.');
  }
  if (!res.ok) throw new Error('Place search failed. Try again in a moment.');
  const j = await res.json();
  return parsePhoton(j.features);
}