import { Link } from 'react-router-dom';
import { useAuth } from '../../controllers/AuthContext.jsx';
import { useTripsController } from '../../controllers/useTripsController.js';
import PlaceSearch from '../components/PlaceSearch.jsx';

export default function TripsPage() {
  const { user, logout } = useAuth();
  const c = useTripsController();

  return (
    <div className="page">
      <header className="topbar">
        <h2>ConvoyIQ</h2>
        <div><span className="muted">{user.name}</span> <button className="link" onClick={logout}>Sign out</button></div>
      </header>
      {c.err && <div className="error">{c.err}</div>}

      <div className="grid2">
        <form className="card" onSubmit={c.create}>
          <h3>Start a trip</h3>
          <input placeholder="Trip name" value={c.name} onChange={(e) => c.setName(e.target.value)} required />
          <div className="muted small">Destination (recommended: it lets ConvoyIQ pick the lead vehicle)</div>
          <PlaceSearch placeholder="Search a place" onSelect={c.setDest} />
          {c.dest && <div className="small">Selected: <b>{c.dest.label}</b> <button type="button" className="link" onClick={() => c.setDest(null)}>clear</button></div>}
          <button className="primary" disabled={c.busy}>Create trip</button>
        </form>

        <form className="card" onSubmit={c.join}>
          <h3>Join a trip</h3>
          <input placeholder="6-character code" value={c.code} maxLength={6}
            onChange={(e) => c.setCode(e.target.value.toUpperCase())} required />
          <button className="primary" disabled={c.busy}>Join</button>
        </form>
      </div>

      <section className="card">
        <h3>Your trips</h3>
        {c.trips === null && <div className="muted">Loading…</div>}
        {c.trips?.length === 0 && <div className="muted">No trips yet. Create one or join with a code.</div>}
        <ul className="trip-list">
          {c.trips?.map((t) => (
            <li key={t.id}>
              <Link to={`/trip/${t.id}`}>
                <b>{t.name}</b>
                <span className="muted small"> code {t.code} · {t.role} · {t.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}