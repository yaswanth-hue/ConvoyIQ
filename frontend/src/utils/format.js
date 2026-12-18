export function fmtDuration(s) {
  if (s == null) return '–';
  const m = Math.round(s / 60);
  if (m < 1) return '<1 min';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const fmtDistance = (m) => (m == null ? '–' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
export const kmh = (ms) => (ms == null ? null : Math.round(ms * 3.6));

const COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#4d7c0f'];
export const colorFor = (id) => COLORS[Math.abs(Number(id) || 0) % COLORS.length];

/** Feed text for the alerts list: { text, level: 'warn' | 'ok' | 'info' | 'muted' } or null. */
export function eventText(e, primary) {
  if (e.type === 'separation') {
    const isPrimary = e.detector === primary;
    const verb = e.state === 'start' ? 'is falling behind' : 'has rejoined';
    return {
      text: `${e.name} ${verb} (${e.gapM} m, ${e.detector} rule)`,
      level: !isPrimary ? 'muted' : e.state === 'start' ? 'warn' : 'ok',
    };
  }
  if (e.type === 'signal') {
    return e.state === 'lost'
      ? { text: `${e.name} lost signal`, level: 'warn' }
      : { text: `${e.name} is back online`, level: 'ok' };
  }
  if (e.type === 'stop') {
    if (e.state === 'arrived') return { text: `${e.name} reached ${e.stopName}`, level: 'info' };
    if (e.state === 'group-complete') return { text: `Everyone reached ${e.stopName}`, level: 'ok' };
    return null; // 'left' is noise in the feed
  }
  if (e.type === 'destination') return { text: `${e.name} arrived at the destination`, level: 'ok' };
  return null;
}

/** Short sentence for spoken alerts, or null when an event is not worth interrupting for. */
export function spokenText(e, primary) {
  if (e.type === 'separation' && e.detector === primary) {
    return e.state === 'start' ? `${e.name} is falling behind` : `${e.name} has rejoined the convoy`;
  }
  if (e.type === 'signal' && e.state === 'lost') return `${e.name} lost signal`;
  if (e.type === 'stop' && e.state === 'group-complete') return `Everyone has reached ${e.stopName}`;
  if (e.type === 'destination' && e.state === 'arrived') return `${e.name} has arrived`;
  return null;
}
