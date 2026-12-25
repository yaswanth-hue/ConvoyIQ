import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { colorFor } from '../../utils/format.js';
import { bearingDeg, distanceM } from '../../utils/nav.js';

// OpenStreetMap raster tiles: fine for a demo/project. For heavy use, switch to a tile provider with a key.
const STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.6, 'raster-brightness-max': 0.65 } }],
};
const EMPTY = { type: 'FeatureCollection', features: [] };

function stopPopup(s, onRemove) {
  const box = document.createElement('div');
  box.className = 'stop-pop';
  const t = document.createElement('b');
  t.textContent = s.name;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'danger';
  b.textContent = 'Remove stop';
  b.onclick = () => onRemove(s.id);
  box.append(t, b);
  return box;
}

function el(cls, text) {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  return d;
}

export default function MapView({
  people, selfId, leaderId, primary, stops, destination, myRoute, regroups, mode, onMapClick, recenterKey,
  pending, myPos, navView = 'off', navLine, onUserMove, onRemoveStop, rally,
}) {
  const box = useRef(null);
  const map = useRef(null);
  const [ready, setReady] = useState(false);
  const peopleMk = useRef(new Map());
  const stopMk = useRef(new Map());
  const destMk = useRef(null);
  const fitted = useRef(false);
  const clickRef = useRef(onMapClick);
  const modeRef = useRef(mode);
  const meMk = useRef(null);
  const pendMk = useRef(null);
  const rallyMk = useRef(null);
  const lastNav = useRef({ pos: null, bearing: 0 });
  const navViewRef = useRef(navView);
  const moveRef = useRef(onUserMove);
  const removeRef = useRef(onRemoveStop);
  clickRef.current = onMapClick;
  modeRef.current = mode;
  navViewRef.current = navView;
  moveRef.current = onUserMove;
  removeRef.current = onRemoveStop;

  // create the map once
  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current, style: STYLE, center: [78.4867, 17.385], zoom: 11 });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('load', () => {
      m.addSource('my-route', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'my-route', type: 'line', source: 'my-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#2563eb', 'line-width': 5, 'line-opacity': 0.8 },
      });
      m.addSource('nav-route', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'nav-casing', type: 'line', source: 'nav-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 11 },
      });
      m.addLayer({
        id: 'nav-line', type: 'line', source: 'nav-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#1a73e8', 'line-width': 7 },
      });
      m.addSource('rally-route', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'rally-route', type: 'line', source: 'rally-route',
        paint: { 'line-color': '#059669', 'line-width': 4, 'line-dasharray': [1, 1.5] },
      });
      m.addSource('regroups', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'regroups', type: 'line', source: 'regroups',
        paint: { 'line-color': '#f97316', 'line-width': 4, 'line-dasharray': [2, 1.5] },
      });
      setReady(true);
    });
    m.on('click', (e) => {
      if (modeRef.current !== 'none') clickRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });
    // panning by hand while navigating stops the camera from following the vehicle
    m.on('dragstart', (e) => { if (e.originalEvent && navViewRef.current === 'follow') moveRef.current?.(); });
    map.current = m;
    const people_ = peopleMk.current;
    const stops_ = stopMk.current;
    return () => {
      m.remove();
      map.current = null;
      people_.clear();
      stops_.clear();
      destMk.current = null;
      meMk.current = null;
      pendMk.current = null;
      rallyMk.current = null;
      fitted.current = false;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (map.current) map.current.getCanvas().style.cursor = mode !== 'none' ? 'crosshair' : '';
  }, [mode]);

  const fitAll = () => {
    const m = map.current;
    if (!m) return;
    const b = new maplibregl.LngLatBounds();
    let n = 0;
    for (const mk of peopleMk.current.values()) { b.extend(mk.getLngLat()); n++; }
    if (destination) { b.extend([destination.lng, destination.lat]); n++; }
    if (n === 1) m.easeTo({ center: b.getCenter(), zoom: 15 });
    else if (n > 1) m.fitBounds(b, { padding: 70, maxZoom: 16, duration: 600 });
  };

  // people markers
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const seen = new Set();
    for (const p of people) {
      if (p.lat == null || p.lng == null) continue;
      if (p.userId === selfId && navView !== 'off') continue; // the smooth local marker stands in for me
      seen.add(p.userId);
      let mk = peopleMk.current.get(p.userId);
      if (!mk) {
        mk = new maplibregl.Marker({ element: el('mk', (p.name || '?')[0].toUpperCase()) })
          .setLngLat([p.lng, p.lat]).addTo(m);
        peopleMk.current.set(p.userId, mk);
      }
      mk.setLngLat([p.lng, p.lat]);
      const node = mk.getElement();
      node.style.setProperty('--c', colorFor(p.userId));
      node.title = p.name;
      node.dataset.name = p.name;
      node.classList.toggle('lost', p.status === 'lost');
      node.classList.toggle('behind', p.status !== 'lost' && !!p.flags?.[primary]);
      node.classList.toggle('self', p.userId === selfId);
      node.classList.toggle('leader', p.userId === leaderId);
    }
    for (const [id, mk] of peopleMk.current) {
      if (!seen.has(id)) { mk.remove(); peopleMk.current.delete(id); }
    }
    if (!fitted.current && seen.size) { fitAll(); fitted.current = true; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, ready, selfId, leaderId, primary, navView]);

  // stop + destination markers
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const ids = new Set(stops.map((s) => s.id));
    stops.forEach((s, i) => {
      let mk = stopMk.current.get(s.id);
      if (!mk) {
        mk = new maplibregl.Marker({ element: el('mk-stop', String(i + 1)) }).setLngLat([s.lng, s.lat]).addTo(m);
        mk.setPopup(new maplibregl.Popup({ offset: 18 }).setDOMContent(stopPopup(s, (id) => removeRef.current?.(id))));
        stopMk.current.set(s.id, mk);
      }
      mk.setLngLat([s.lng, s.lat]);
      const node = mk.getElement();
      node.textContent = String(i + 1); // keep numbers 1..n after a stop is removed
      node.title = s.name;
    });
    for (const [id, mk] of stopMk.current) if (!ids.has(id)) { mk.remove(); stopMk.current.delete(id); }

    if (destination) {
      if (!destMk.current) destMk.current = new maplibregl.Marker({ element: el('mk-dest', '🏁') }).setLngLat([destination.lng, destination.lat]).addTo(m);
      destMk.current.setLngLat([destination.lng, destination.lat]);
      destMk.current.getElement().title = destination.name || 'Destination';
    } else if (destMk.current) {
      destMk.current.remove();
      destMk.current = null;
    }
  }, [stops, destination, ready]);

  // routes
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const navigating = navLine?.length > 1;
    m.getSource('nav-route').setData(
      navigating ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: navLine } } : EMPTY,
    );
    m.getSource('my-route').setData(
      myRoute && !navigating ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: myRoute.coordinates } } : EMPTY,
    );
    m.getSource('rally-route').setData(
      rally?.coordinates?.length > 1
        ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: rally.coordinates } }
        : EMPTY,
    );
    m.getSource('regroups').setData({
      type: 'FeatureCollection',
      features: Object.values(regroups).map((r) => ({
        type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.coordinates },
      })),
    });
  }, [myRoute, regroups, navLine, rally, ready]);

  // where the group is meeting
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (rally) {
      const at = [rally.target.lng, rally.target.lat];
      if (!rallyMk.current) {
        rallyMk.current = new maplibregl.Marker({ element: el('mk-rally', '⏸'), anchor: 'bottom' }).setLngLat(at).addTo(m);
      }
      rallyMk.current.setLngLat(at);
      rallyMk.current.getElement().title = rally.target.name;
    } else if (rallyMk.current) {
      rallyMk.current.remove();
      rallyMk.current = null;
    }
  }, [rally, ready]);

  useEffect(() => {
    if (ready && recenterKey) fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterKey]);

  // search-result preview pin
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (pending) {
      const at = [pending.place.lng, pending.place.lat];
      if (!pendMk.current) pendMk.current = new maplibregl.Marker({ element: el('mk-pending', '📍'), anchor: 'bottom' }).setLngLat(at).addTo(m);
      pendMk.current.setLngLat(at);
      m.flyTo({ center: at, zoom: Math.max(m.getZoom(), 14), pitch: 0, bearing: 0 });
    } else if (pendMk.current) {
      pendMk.current.remove();
      pendMk.current = null;
    }
  }, [pending, ready]);

  // my vehicle while navigating: driven by the local GPS fix, so it moves smoothly along the line
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (navView === 'off' || !myPos) {
      if (meMk.current) { meMk.current.remove(); meMk.current = null; }
      return;
    }
    const prev = lastNav.current;
    let bearing = prev.bearing;
    if (Number.isFinite(myPos.heading) && (myPos.speed ?? 0) > 1) bearing = myPos.heading;
    else if (prev.pos && distanceM(prev.pos.lat, prev.pos.lng, myPos.lat, myPos.lng) > 4) bearing = bearingDeg(prev.pos, myPos);
    const moved = !prev.pos || distanceM(prev.pos.lat, prev.pos.lng, myPos.lat, myPos.lng) > 4;
    lastNav.current = { pos: moved ? myPos : prev.pos, bearing };
    if (!meMk.current) {
      meMk.current = new maplibregl.Marker({ element: el('mk-me', '▲'), rotationAlignment: 'map', pitchAlignment: 'map' })
        .setLngLat([myPos.lng, myPos.lat]).addTo(m);
    }
    meMk.current.setLngLat([myPos.lng, myPos.lat]).setRotation(bearing);
    if (navView === 'follow') {
      m.easeTo({ center: [myPos.lng, myPos.lat], bearing, duration: 900, easing: (t) => t, padding: { top: 170, bottom: 30, left: 0, right: 0 } });
    }
  }, [myPos, navView, ready]);

  // entering follow: tilt and zoom in once; leaving navigation: back to a flat north-up map
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (navView === 'follow') {
      m.easeTo({
        zoom: 16.5, pitch: 55, duration: 700,
        ...(myPos ? { center: [myPos.lng, myPos.lat] } : {}),
        padding: { top: 170, bottom: 30, left: 0, right: 0 },
      });
    } else if (navView !== 'free') { // 'free' (user panned) keeps the tilt they had
      m.easeTo({ pitch: 0, duration: 500, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navView, ready]);

  // overview: whole route + everyone on screen, names on the pins
  useEffect(() => {
    box.current?.classList.toggle('show-names', navView === 'overview');
    const m = map.current;
    if (!m || !ready || navView !== 'overview') return;
    const b = new maplibregl.LngLatBounds();
    let n = 0;
    const add = (pt) => { b.extend(pt); n++; };
    for (const mk of peopleMk.current.values()) add(mk.getLngLat());
    if (myPos) add([myPos.lng, myPos.lat]);
    stops.forEach((s) => add([s.lng, s.lat]));
    if (destination) add([destination.lng, destination.lat]);
    (navLine ?? []).forEach((c, i, a) => { if (i % Math.ceil(a.length / 200 || 1) === 0) add(c); });
    if (n > 1) m.fitBounds(b, { padding: { top: 120, bottom: 110, left: 50, right: 50 }, maxZoom: 16, duration: 700, pitch: 0, bearing: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navView, ready, stops.length, destination?.lat, destination?.lng]);

  return <div ref={box} className="map" />;
}