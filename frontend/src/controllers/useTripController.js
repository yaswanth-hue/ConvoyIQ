import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useNavigation } from './useNavigation.js';
import { useTripSocket } from './useTripSocket.js';
import { useGeolocation, useWakeLock } from './useGeolocation.js';
import { handleVoice } from './voiceController.js';
import { tripApi } from '../models/tripApi.js';
import { spokenText } from '../utils/format.js';
import { canSpeak, speak } from '../utils/voice.js';

/** Everything the live trip screen needs: data, sharing, plan editing and voice. The view only renders. */
export function useTripController(tripId) {
  const { user } = useAuth();
  const [trip, setTrip] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [sharing, setSharing] = useState(false);
  const [speakOn, setSpeakOn] = useState(false);
  const [mode, setMode] = useState('none'); // 'none' | 'stop' | 'destination' (what a map click does)
  const [stopName, setStopName] = useState('');
  const [recenterKey, setRecenterKey] = useState(0);
  const [notice, setNotice] = useState('');
  const [myPos, setMyPos] = useState(null);          // latest local GPS fix (drives navigation)
  const [navOn, setNavOn] = useState(false);
  const [navView, setNavView] = useState('follow');  // 'follow' | 'overview' | 'free' (user panned)
  const [pending, setPending] = useState(null);      // { kind: 'stop' | 'destination', place } awaiting confirmation
  const [saving, setSaving] = useState(false);
  const viewBeforePick = useRef('follow');
  const lastPos = useRef(null);
  const lastSent = useRef(0);
  const speakRef = useRef(false);
  speakRef.current = speakOn;

  useEffect(() => { tripApi.get(tripId).then(setTrip).catch((e) => setLoadErr(e.message)); }, [tripId]);

  // people who join later should appear in the Convoy list without a page reload
  useEffect(() => {
    const h = setInterval(() => {
      tripApi.get(tripId).then((t) => setTrip((cur) => cur && ({ ...cur, members: t.members }))).catch(() => { });
    }, 10000);
    return () => clearInterval(h);
  }, [tripId]);

  const onPlan = useCallback((p) => setTrip((t) => t && ({
    ...t,
    destLat: p.destination?.lat ?? null,
    destLng: p.destination?.lng ?? null,
    destName: p.destination?.name ?? null,
    stops: p.stops,
  })), []);

  const onEvent = (e, primary) => {
    const t = spokenText(e, primary);
    if (speakRef.current && t) speak(t);
    if (e.userId === user.id && e.type === 'separation' && e.state === 'start' && e.detector === primary) {
      navigator.vibrate?.([200, 100, 200]);
    }
  };

  // spoken instruction when a regroup point is announced (not on the silent list updates)
  const onRally = (r) => {
    if (!speakRef.current || r.reason === 'update') return;
    const names = r.laggards.map((l) => l.name).filter(Boolean).join(' and ');
    const mine = r.laggards.some((l) => l.userId === user.id);
    speak(mine ? `Head to ${r.target.name}. The group will wait there.` : `Wait at ${r.target.name}${names ? ` for ${names}` : ''}.`);
  };

  const sock = useTripSocket(tripId, { onEvent, onPlan, onRally });
  const { emitLocation } = sock;

  // ---- location sharing ----
  const send = useCallback((c) => {
    emitLocation({ tripId, lat: c.lat, lng: c.lng, speed: c.speed, heading: c.heading, accuracy: c.accuracy });
    lastSent.current = Date.now();
  }, [emitLocation, tripId]);

  const onPosition = (p) => {
    const c = p.coords;
    lastPos.current = { lat: c.latitude, lng: c.longitude, speed: c.speed, heading: c.heading, accuracy: c.accuracy };
    setMyPos(lastPos.current);
    if (Date.now() - lastSent.current >= 3000) send(lastPos.current);
  };

  const active = sharing && sock.joined;
  const geo = useGeolocation(active, onPosition);
  useWakeLock(active);

  // Heartbeat: a stopped vehicle may not trigger new GPS fixes; resend so it is not marked "no signal".
  useEffect(() => {
    if (!active) return undefined;
    const h = setInterval(() => {
      if (lastPos.current && Date.now() - lastSent.current >= 4000) send(lastPos.current);
    }, 1000);
    return () => clearInterval(h);
  }, [active, send]);

  // ---- derived data ----
  const people = useMemo(() => (sock.state?.members ?? []).map((m) => {
    const l = sock.live[m.userId];
    return l && l.ts >= (m.ts ?? 0) ? { ...m, lat: l.lat, lng: l.lng, speed: l.speed ?? m.speed } : m;
  }), [sock.state, sock.live]);

  const destination = trip && trip.destLat != null ? { lat: trip.destLat, lng: trip.destLng, name: trip.destName } : null;
  const isOwner = trip?.ownerId === user.id;

  // ---- navigation: my position -> remaining stops -> destination ----
  const me = sock.state?.members.find((m) => m.userId === user.id);
  const remainingStops = useMemo(() => {
    const all = trip?.stops ?? [];
    if (!me) return all;                                   // not reporting yet: everything is still ahead
    if (me.target?.type !== 'stop') return [];             // heading to the destination (or finished)
    const i = all.findIndex((s) => s.id === me.target.id);
    return i < 0 ? all : all.slice(i);
  }, [trip?.stops, me?.target?.type, me?.target?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const arrived = !!me && !me.target && !!destination;
  const nav = useNavigation({ enabled: navOn, pos: myPos, stops: remainingStops, destination, arrived, tripId });

  // ---- plan editing (server broadcasts the change back via 'trip:plan') ----
  const addStop = async (lat, lng, name) => {
    try {
      await tripApi.addStop(tripId, { name: name || `Stop ${(trip?.stops.length ?? 0) + 1}`, lat, lng, radiusM: 100 });
      setStopName('');
      return true;
    } catch (e) { setNotice(e.message); return false; }
  };
  const deleteStop = (stopId) => tripApi.deleteStop(tripId, stopId).catch((e) => setNotice(e.message));
  const setStatus = (status) => tripApi.setStatus(tripId, status)
    .then(() => setTrip((t) => ({ ...t, status }))).catch((e) => setNotice(e.message));
  const addStopHere = () => lastPos.current && addStop(lastPos.current.lat, lastPos.current.lng, stopName.trim());

  // ---- search -> preview pin -> confirm ----
  const pickPlace = (kind, place) => {
    if (navOn) { if (navView !== 'free') viewBeforePick.current = navView; setNavView('free'); }
    setPending({ kind, place });
  };
  const cancelPending = () => { setPending(null); if (navOn) setNavView(viewBeforePick.current); };
  const confirmPending = async () => {
    if (!pending) return;
    const { kind, place } = pending;
    setSaving(true);
    try {
      if (kind === 'stop') await tripApi.addStop(tripId, { name: place.short, lat: place.lat, lng: place.lng, radiusM: 100 });
      else await tripApi.setDestination(tripId, place.lat, place.lng, place.short);
      setPending(null);
      if (navOn) setNavView(viewBeforePick.current); // the server broadcasts the new plan; navigation re-routes by itself
    } catch (e) { setNotice(e.message); }
    setSaving(false);
  };
  const clearDestination = () => tripApi.setDestination(tripId).catch((e) => setNotice(e.message));

  // ---- navigation on/off (it needs my own location, so it turns sharing on) ----
  const startNav = () => {
    if (!destination && !(trip?.stops.length)) { setNotice('Set a destination first.'); return; }
    if (!sharing) { setSharing(true); setNotice('Location sharing is on so navigation can follow you.'); }
    setNavView('follow');
    setNavOn(true);
  };
  const exitNav = () => { setNavOn(false); setNavView('follow'); setRecenterKey((k) => k + 1); };

  const onMapClick = async ({ lat, lng }) => {
    if (mode === 'stop') await addStop(lat, lng, stopName.trim());
    if (mode === 'destination') await tripApi.setDestination(tripId, lat, lng, 'Destination').catch((e) => setNotice(e.message));
    setMode('none');
  };

  // ---- voice ----
  const say = (t) => { setNotice(t); speak(t); };
  const runVoice = (alts) => handleVoice(alts, {
    members: sock.state?.members ?? [],
    groupEta: sock.state?.groupEta,
    primary: sock.primary,
    lastPos: lastPos.current,
    addStop,
    requestRegroup: sock.requestRegroup,
    setSpeakOn,
    recenter: () => setRecenterKey((k) => k + 1),
    say,
    notify: setNotice,
  });

  return {
    user, trip, loadErr, sock, people, destination, isOwner,
    sharing, toggleSharing: () => setSharing((s) => !s), geoError: geo.error,
    speakOn, toggleSpeak: () => setSpeakOn((s) => !s), canSpeak: canSpeak(),
    mode, setMode, stopName, setStopName, recenterKey, recenter: () => setRecenterKey((k) => k + 1),
    notice, setNotice, canAddHere: !!lastPos.current,
    myPos, nav, navOn, navView, setNavView, startNav, exitNav, onUserMove: () => setNavView('free'),
    pending, saving, pickPlace, cancelPending, confirmPending, clearDestination,
    searchBias: myPos ?? destination ?? trip?.stops?.[0] ?? null,
    addStopHere, deleteStop, setStatus, onMapClick, runVoice,
    copyCode: () => navigator.clipboard?.writeText(trip.code).then(() => setNotice('Code copied')),
    myRegroup: sock.regroups[user.id],
  };
}