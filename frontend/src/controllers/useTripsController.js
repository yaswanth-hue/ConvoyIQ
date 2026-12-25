import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tripApi } from '../models/tripApi.js';
import { codeOk, normalizeCode } from '../utils/validate.js';

/** State + actions for the trips home page: my trips and joining with a code. */
export function useTripsController() {
  const nav = useNavigate();
  const [trips, setTrips] = useState(null);
  const [code, setCodeRaw] = useState('');
  const [err, setErr] = useState('');
  const [joinErr, setJoinErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => { setErr(''); tripApi.list().then(setTrips).catch((e) => { setTrips([]); setErr(e.message); }); };
  useEffect(load, []);

  const setCode = (v) => { setCodeRaw(normalizeCode(v)); setJoinErr(''); };

  const join = async (e) => {
    e?.preventDefault();
    if (!codeOk(code)) { setJoinErr('Enter the 6-character code'); return; }
    setBusy(true); setJoinErr('');
    try { const t = await tripApi.join(code); nav(`/trip/${t.id}`, { viewTransition: true }); }
    catch (ex) { setJoinErr(ex.message || 'Could not join that trip'); setBusy(false); }
  };

  return { trips, code, setCode, err, joinErr, busy, join, reload: load };
}