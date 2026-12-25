import { fmtDistance as fmtDist, fmtDuration } from '../../utils/format.js';

const km = (m) => (m >= 100000 ? `${Math.round(m / 1000)} km` : fmtDist(m));
const SOURCE = { tomtom: 'Live traffic', osrm: 'No live traffic', estimate: 'Rough estimate' };

/** Total driving time for the whole route in the chosen order; updates when stops are added, removed or reordered. */
export default function RouteEstimate({ plan, stopCount }) {
    const { route, loading, error } = plan;
    if (!route && !loading && !error) return null;
    return (
        <div className={`cq-estimate${loading ? ' loading' : ''}`} aria-live="polite">
            <small>Estimated driving time, in this order</small>
            {route ? (
                <>
                    <b>{fmtDuration(route.durationS)}</b>
                    <span>{km(route.distanceM)} · {stopCount ? `${stopCount} stop${stopCount > 1 ? 's' : ''} on the way` : 'no stops on the way'}{loading ? ' · updating…' : ''}</span>
                    <span className="cq-foot2">Driving time only, not counting time spent at stops.{SOURCE[route.source] ? ` ${SOURCE[route.source]}.` : ''}</span>
                </>
            ) : loading ? <span>Calculating the route…</span> : <span className="err">{error}</span>}
        </div>
    );
}