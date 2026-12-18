import { colorFor, fmtDistance, fmtDuration } from '../../utils/format.js';

const clock = (s) => new Date(Date.now() + s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Turn card (top), trip bar (bottom) and, in overview, everyone's coordinates. Pure view: all state comes in as props. */
export default function NavOverlay({
    on, canStart, view, setView, onStart, onExit, nav, hasPos, geoError, people, selfId, hidden,
}) {
    if (!on) {
        return canStart && !hidden
            ? <button className="nav-start primary" onClick={onStart}>▶ Start navigation</button>
            : null;
    }
    const g = nav.guide;
    const toggle = view === 'follow'
        ? { label: 'Overview', next: 'overview' }
        : { label: view === 'overview' ? 'Back to navigation' : 'Re-center', next: 'follow' };

    return (
        <>
            <div className="nav-card" role="status">
                {nav.error ? (
                    <div className="row between"><span className="warn-text">{nav.error}</span>{nav.retry && <button onClick={nav.retry}>Retry</button>}</div>
                ) : !hasPos ? (
                    <span>{geoError || 'Waiting for your GPS location…'}</span>
                ) : !g ? (
                    <span>Finding the best route…</span>
                ) : g.arrivedEnd ? (
                    <div className="nav-main"><span className="nav-arrow">⚑</span><b>You have arrived</b></div>
                ) : (
                    <div className="nav-main">
                        <span className="nav-arrow" aria-hidden="true">{g.arrow}</span>
                        <div className="grow">
                            <div className="nav-dist">{fmtDistance(g.distToNextM)}</div>
                            <div className="nav-text">{g.instruction}</div>
                            {nav.rerouting ? <div className="small muted">Rerouting…</div> : g.road && <div className="small muted">on {g.road}</div>}
                        </div>
                    </div>
                )}
            </div>

            {view === 'overview' && (
                <div className="nav-people">
                    <b className="small">Convoy positions</b>
                    <ul>
                        {people.filter((p) => p.lat != null).map((p) => (
                            <li key={p.userId}>
                                <span className="dot" style={{ background: colorFor(p.userId) }} />
                                <span className="grow"><b>{p.name}{p.userId === selfId ? ' (you)' : ''}</b>
                                    <span className="muted small coord">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</span></span>
                            </li>
                        ))}
                        {!people.some((p) => p.lat != null) && <li className="muted small">Nobody is sharing a location yet</li>}
                    </ul>
                </div>
            )}

            {!hidden && (
                <div className="nav-bar">
                    <div className="grow">
                        {g ? (
                            <>
                                <b>{fmtDuration(g.remainingS)}</b> <span className="muted">· {fmtDistance(g.remainingM)} · arrive {clock(g.remainingS)}{g.live ? ' · live traffic' : ''}</span>
                            </>
                        ) : <span className="muted">Navigation on</span>}
                    </div>
                    <button onClick={() => setView(toggle.next)}>{toggle.label}</button>
                    <button className="danger" onClick={onExit}>Exit</button>
                </div>
            )}
        </>
    );
}