import { eventText, fmtDistance, fmtDuration } from '../../utils/format.js';

export function RegroupBanners({ regroups, selfId, rally }) {
  const list = Object.values(regroups);
  // everyone who is not catching up is asked to wait at the regroup point
  const waiting = rally && !rally.laggards.some((l) => l.userId === selfId) ? rally : null;
  if (!list.length && !waiting) return null;
  return (
    <div className="banners">
      {waiting && (
        <div className="banner wait">
          <b>Wait at {waiting.target.name}</b>
          <div>
            {waiting.laggards.map((l) => l.name).join(' and ')} {waiting.laggards.length > 1 ? 'are' : 'is'} catching up.
            {waiting.leaderEtaS ? <> {waiting.leaderName} reaches it in {fmtDuration(waiting.leaderEtaS)}.</> : null}
          </div>
        </div>
      )}
      {list.map((r) => {
        const mine = r.userId === selfId;
        return (
          <div key={r.userId} className={`banner ${mine ? 'mine' : ''}`}>
            <b>{mine ? 'You are falling behind' : `${r.name} is falling behind`}</b>
            <div>
              Regroup at <b>{r.target.name}</b>: {r.source === 'estimate' ? '~' : ''}{fmtDuration(r.durationS)} ({fmtDistance(r.distanceM)}).
              {r.leaderEtaS != null && <> {r.leaderName} needs {fmtDuration(r.leaderEtaS)}.</>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Alerts({ events, primary }) {
  const rows = events.map((e, i) => ({ e, i, v: eventText(e, primary) })).filter((r) => r.v).slice(0, 14);
  return (
    <section className="card">
      <h3>Alerts</h3>
      {!rows.length && <div className="muted small">Nothing yet. Events appear here as the convoy moves.</div>}
      <ul className="alerts">
        {rows.map(({ e, i, v }) => (
          <li key={`${e.ts}-${i}`} className={`${v.level} ${e.type}`}>
            <span className="time">{new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            {v.text}
          </li>
        ))}
      </ul>
    </section>
  );
}