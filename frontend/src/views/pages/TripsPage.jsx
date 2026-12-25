import { Link } from 'react-router-dom';
import { useAuth } from '../../controllers/AuthContext.jsx';
import { useTripsController } from '../../controllers/useTripsController.js';
import AppShell from '../components/AppShell.jsx';
import Button from '../components/ui/Button.jsx';
import CodeInput from '../components/ui/CodeInput.jsx';

const STATUS = { planned: ['Planned', 'plan'], active: ['Live', 'live'], ended: ['Ended', 'end'] };
const chev = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>;

export default function TripsPage() {
  const { user } = useAuth();
  const c = useTripsController();
  const first = (user.name || '').trim().split(' ')[0];

  return (
    <AppShell pageTitle="Your trips">
      <div className="cq-rise" style={{ '--i': 0 }}>
        <h1 className="cq-h1">Hi{first ? `, ${first}` : ''}</h1>
        <p className="cq-sub">Where is the convoy headed?</p>
      </div>

      <div className="cq-actions">
        <Link to="/trips/new" viewTransition className="cq-new cq-rise" style={{ '--i': 1 }}>
          <span className="cq-plus" aria-hidden="true">+</span>
          <span><b>Start a new trip</b><small>Pick a destination and invite your group</small></span>
        </Link>
        <form className="cq-join cq-rise" style={{ '--i': 2 }} onSubmit={c.join} noValidate>
          <label className="cq-label">Have a code? Join a trip</label>
          <CodeInput value={c.code} onChange={c.setCode} />
          {c.joinErr && <div className="cq-msg err" role="alert">{c.joinErr}</div>}
          <Button block variant="ghost" loading={c.busy} disabled={c.code.length < 6} type="submit">{c.busy ? 'Joining…' : 'Join trip'}</Button>
        </form>
      </div>

      <h2 className="cq-h2 cq-rise" style={{ '--i': 3 }}>Your trips</h2>
      {c.err && <div className="cq-alert" role="alert">{c.err} <button className="cq-link cq-plain" onClick={c.reload}>Try again</button></div>}
      {c.trips === null && <div className="cq-list" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="cq-skel" />)}</div>}
      {c.trips?.length === 0 && !c.err && (
        <div className="cq-empty cq-rise" style={{ '--i': 4 }}>
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M8 48c10 0 10-18 20-18s10-12 28-12" stroke="#dcc8aa" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 8" /><circle cx="10" cy="48" r="5" fill="#628280" /><path d="M56 18l-6-12a7 7 0 1 1 12 0z" fill="#cd6e30" /></svg>
          <b>No trips yet</b>
          <span>Start one, or enter a code from a friend to join theirs.</span>
        </div>
      )}
      <ul className="cq-list">
        {c.trips?.map((t, i) => {
          const [label, tone] = STATUS[t.status] || [t.status, 'plan'];
          return (
            <li key={t.id} className="cq-rise" style={{ '--i': 4 + i }}>
              <Link to={`/trip/${t.id}`} viewTransition className="cq-trip">
                <span className={`cq-dot-s ${tone}`} aria-hidden="true" />
                <span className="cq-trip-main">
                  <b>{t.name}</b>
                  <small>{t.role === 'owner' ? 'You started this' : 'Member'} · code {t.code}</small>
                </span>
                <span className={`cq-chip ${tone}`}>{label}</span>
                <span className="cq-chev">{chev}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </AppShell>
  );
}