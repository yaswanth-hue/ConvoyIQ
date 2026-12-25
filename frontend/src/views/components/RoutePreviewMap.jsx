import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

// Same OpenStreetMap tiles as the live map, dimmed and desaturated to sit well in the dark theme.
const STYLE = {
    version: 8,
    sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' } },
    layers: [{ id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-brightness-max': 0.6, 'raster-saturation': -0.5, 'raster-contrast': 0.15 } }],
};

function marker(kind, text) {
    const d = document.createElement('div');
    d.className = `cq-mk ${kind}`;
    d.textContent = text ?? '';
    if (kind === 'dest') d.innerHTML = '<svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true"><path d="M17 41C17 41 2 26 2 15a15 15 0 0 1 30 0c0 11-15 26-15 26z" fill="#cd6e30" stroke="#0f1c20" stroke-width="2"/><circle cx="17" cy="15" r="5.5" fill="#0f1c20"/></svg>';
    return d;
}

/** Read-only map of a planned route: line, start dot, numbered stops and a destination pin. */
export default function RoutePreviewMap({ route, origin, stops, dest }) {
    const box = useRef(null);
    useEffect(() => {
        const map = new maplibregl.Map({ container: box.current, style: STYLE, center: [dest.lng, dest.lat], zoom: 9, attributionControl: { compact: true }, cooperativeGestures: true });
        const pts = [...(origin ? [[origin.lng, origin.lat]] : []), ...stops.map((s) => [s.lng, s.lat]), [dest.lng, dest.lat]];
        const all = route?.coordinates?.length ? route.coordinates : pts;
        const add = (kind, p, text) => new maplibregl.Marker({ element: marker(kind, text), anchor: kind === 'dest' ? 'bottom' : 'center' }).setLngLat(p).addTo(map);
        map.on('load', () => {
            if (route?.coordinates?.length) {
                map.addSource('route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: route.coordinates } } });
                map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0f1c20', 'line-width': 9, 'line-opacity': 0.7 } });
                map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e0813f', 'line-width': 5 } });
            }
            if (origin) add('start', [origin.lng, origin.lat]);
            stops.forEach((s, i) => add('stop', [s.lng, s.lat], String(i + 1)));
            add('dest', [dest.lng, dest.lat]);
            const b = all.reduce((bb, p) => bb.extend(p), new maplibregl.LngLatBounds(all[0], all[0]));
            map.fitBounds(b, { padding: { top: 60, bottom: 50, left: 40, right: 40 }, maxZoom: 15, duration: 900 });
        });
        const ro = new ResizeObserver(() => map.resize()); // keeps the canvas matched to its box (rotation, layout changes)
        ro.observe(box.current);
        return () => { ro.disconnect(); map.remove(); };
    }, [route, origin, stops, dest]);
    return <div ref={box} className="cq-map" role="img" aria-label="Map of the planned route" />;
}