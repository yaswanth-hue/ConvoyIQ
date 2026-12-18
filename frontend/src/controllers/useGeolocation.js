import { useEffect, useRef, useState } from 'react';

/** Watches the device position while `active`. Needs HTTPS (or localhost). */
export function useGeolocation(active, onPosition) {
  const [error, setError] = useState(null);
  const cb = useRef(onPosition);
  cb.current = onPosition;

  useEffect(() => {
    if (!active) return undefined;
    if (!('geolocation' in navigator)) { setError('This browser has no geolocation support.'); return undefined; }
    setError(null);
    const id = navigator.geolocation.watchPosition(
      (p) => cb.current(p),
      (e) => setError(e.code === 1 ? 'Location permission denied. Allow it in the browser settings.' : e.message),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);

  return { error };
}

/** Keeps the screen on while sharing (mobile browsers stop GPS when the screen locks). */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return undefined;
    let lock = null;
    let cancelled = false;
    const acquire = async () => {
      try { lock = await navigator.wakeLock.request('screen'); if (cancelled) lock.release(); } catch { /* denied */ }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); lock?.release().catch(() => {}); };
  }, [active]);
}
