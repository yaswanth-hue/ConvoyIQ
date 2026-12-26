import { useCallback, useEffect, useRef, useState } from 'react';
import { tripApi } from '../models/tripApi.js';
import { connectSocket } from '../models/socketClient.js';

/** Connects to a trip room and exposes live state. */
export function useTripSocket(tripId, { onEvent, onPlan, onRally } = {}) {
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState(null);
  const [state, setState] = useState(null);       // latest trip:state snapshot
  const [live, setLive] = useState({});           // userId -> latest raw location (smoother than 2 s snapshots)
  const [events, setEvents] = useState([]);
  const [myRoute, setMyRoute] = useState(null);   // route to my next target
  const [regroups, setRegroups] = useState({});   // userId -> regroup suggestion
  const [primary, setPrimary] = useState('window');
  const [rally, setRally] = useState(null);       // where the group is meeting: { target, laggards, leaderName, leaderEtaS, coordinates }

  const [messages, setMessages] = useState([]);
  const addMessages = (list) => setMessages((prev) => [...new Map([...prev, ...list].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id));

  const sock = useRef(null);
  const primaryRef = useRef('window');
  const cbs = useRef({});
  cbs.current = { onEvent, onPlan, onRally };

  useEffect(() => {
    const s = connectSocket();
    sock.current = s;

    const join = () => s.emit('trip:join', { tripId }, (ack) => {
      if (ack?.ok) {
        primaryRef.current = ack.primaryDetector;
        setPrimary(ack.primaryDetector);
        setState(ack.state);
        setJoined(true);
        setError(null);
        tripApi.messages(tripId).then(addMessages).catch(() => { }); // also fills the gap after a reconnect
      } else {
        setError(ack?.error || 'Could not join the trip');
      }
    });

    s.on('connect', () => { setConnected(true); join(); });
    s.on('disconnect', () => { setConnected(false); setJoined(false); });
    s.on('connect_error', (e) => setError(e.message === 'unauthorized' ? 'Session expired. Please sign in again.' : e.message));
    s.on('trip:state', (st) => setState(st));
    s.on('location:update', (l) => setLive((prev) => ({ ...prev, [l.userId]: l })));
    s.on('route:update', (r) => setMyRoute(r));
    s.on('regroup:suggestion', (r) => setRegroups((prev) => ({ ...prev, [r.userId]: r })));
    s.on('regroup:rally', (r) => { setRally(r); cbs.current.onRally?.(r); });
    s.on('regroup:clear', () => setRally(null));
    s.on('chat:new', (m) => addMessages([m]));
    s.on('trip:plan', (p) => cbs.current.onPlan?.(p));
    s.on('convoy:event', (e) => {
      setEvents((prev) => [e, ...prev].slice(0, 60));
      if (e.type === 'separation' && e.state === 'end' && e.detector === primaryRef.current) {
        setRegroups((prev) => {
          if (!prev[e.userId]) return prev;
          const next = { ...prev };
          delete next[e.userId];
          return next;
        });
      }
      cbs.current.onEvent?.(e, primaryRef.current);
    });

    return () => { s.emit('trip:leave', { tripId }); s.close(); sock.current = null; };
  }, [tripId]);

  const emitLocation = useCallback((p) => sock.current?.emit('location:update', p), []);
  const requestRegroup = useCallback(
    () => new Promise((resolve) => {
      if (!sock.current) return resolve({ ok: false, error: 'Not connected' });
      return sock.current.emit('regroup:request', { tripId }, resolve);
    }),
    [tripId],
  );

  return { messages, connected, joined, error, state, live, events, myRoute, regroups, rally, primary, emitLocation, requestRegroup };
}