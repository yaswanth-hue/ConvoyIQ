const uniq = (a) => [...new Set(a.filter(Boolean))];

/**
 * Photon (OpenStreetMap, built for search-as-you-type) GeoJSON features -> place rows:
 *   { id, name, detail, short, label, lat, lng }
 *   name   = title line        ("Gachibowli")
 *   detail = subtitle line     ("Serilingampalle, Hyderabad, Telangana, India")
 *   short  = what we store     ("Gachibowli, Hyderabad")
 */
export function parsePhoton(features = []) {
    const out = [];
    const seen = new Set();
    for (const f of features) {
        const p = f?.properties ?? {};
        const [lng, lat] = f?.geometry?.coordinates ?? [];
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const street = [p.housenumber, p.street].filter(Boolean).join(' ');
        const name = p.name || street || p.city || p.county || p.state || p.country;
        if (!name) continue;
        const area = p.district || p.locality;
        const city = p.city || p.county;
        const detail = uniq([p.name && street, area, city, p.state, p.country]).filter((x) => x !== name).join(', ');
        const short = uniq([name, area || city || p.state]).join(', ');
        const label = detail ? `${name}, ${detail}` : name;
        const id = p.osm_id != null ? `${p.osm_type}${p.osm_id}` : `${lat},${lng}`;
        if (seen.has(id) || seen.has(label)) continue;
        seen.add(id);
        seen.add(label);
        out.push({ id, name, detail, short, label, lat, lng });
    }
    return out;
}