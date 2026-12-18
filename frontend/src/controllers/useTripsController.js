import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tripApi } from '../models/tripApi.js';

/** State + actions for the "my trips" page. */
export function useTripsController() {
  const nav = useNavigate();
  const [trips, setTrips] = useState(null);
  const [name, setName] = useState('');
  const [dest, setDest] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { tripApi.list().then(setTrips).catch((e) => setErr(e.message)); }, []);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const destination = dest ? { lat: dest.lat, lng: dest.lng, name: dest.short } : undefined;
      const t = await tripApi.create(name, destination);
      nav(`/trip/${t.id}`);
    } catch (ex) { setErr(ex.message); setBusy(false); }
  };

  const join = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const t = await tripApi.join(code);
      nav(`/trip/${t.id}`);
    } catch (ex) { setErr(ex.message); setBusy(false); }
  };

  return { trips, name, setName, dest, setDest, code, setCode, err, busy, create, join };
}