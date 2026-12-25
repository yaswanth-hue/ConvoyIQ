import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtDistance as fmtDist, fmtDuration } from '../../utils/format.js';
import { arriveAt, etaCards } from '../../utils/tripPlan.js';
import RoutePreviewMap from './RoutePreviewMap.jsx';
import Button from './ui/Button.jsx';

const fmtDistance = (m) => (m >= 100000 ? `${Math.round(m / 1000)} km` : fmtDist(m)); // long trips: no decimals
const SOURCE = { tomtom: ['Live traffic', 'live'], osrm: ['No live traffic', 'plan'], estimate: ['Rough estimate', 'plan'] };

/** Shown right after the trip is created: the route from the start through every stop, two ETAs, the total, and the code to share. */
export default function TripReady({ trip, route, start, stops, dest, failed }) {
    const [copied, setCopied] = useState(false);
    const cards = etaCards(route, stops, dest, !!start);
    const [srcLabel, srcTone] = SOURCE[route?.source] || [];
    const canShare = typeof navigator !== 'undefined' && !!navigator.share;

    const copy = async () => {
        try { await navigator.clipboard.writeText(trip.code); } catch { /* clipboard blocked: the code is on screen anyway */ }
        setCopied(true); setTimeout(() => setCopied(false), 1800);
    };
    const share = () => navigator.share({ title: 'ConvoyIQ', text: `Join “${trip.name}” on ConvoyIQ with code ${trip.code}`, url: window.location.origin }).catch(() => { });

    const legInto = (k) => route?.legs?.[k - 1]; // the leg that arrives at point k
    const points = [
        { key: 'o', name: start.gps ? 'Your location' : start.short, kind: 'start' },
        ...stops.map((s, i) => ({ key: `s${i}`, name: s.short, kind: 'stop', n: i + 1 })),
        { key: 'd', name: dest.short, kind: 'dest' },
    ];

    return (
        <div className="cq-ready">
            <div className="cq-ready-map cq-rise" style={{ '--i': 0 }}>
                <RoutePreviewMap route={route} origin={start} stops={stops} dest={dest} />
                {srcLabel && <span className={`cq-chip cq-src ${srcTone}`}>{srcLabel}</span>}
            </div>

            <div className="cq-ready-side">
                <div className="cq-done cq-rise" style={{ '--i': 1 }}>
                    <span className="cq-check" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
                    <div><h1 className="cq-h1">Trip created</h1><p className="cq-sub">{trip.name}</p></div>
                </div>

                {cards.length > 0 ? (
                    <>
                        <div className={`cq-etas${cards.length === 1 ? ' one' : ''}`}>
                            {cards.map((c, i) => (
                                <div key={c.key} className="cq-eta cq-rise" style={{ '--i': 2 + i }}>
                                    <small>{c.label}</small>
                                    <b>{fmtDuration(c.durationS)}</b>
                                    <span>Arrive about {arriveAt(c.durationS)} · {fmtDistance(c.distanceM)}</span>
                                    <em>{c.place}</em>
                                </div>
                            ))}
                        </div>
                        <div className="cq-total cq-rise" style={{ '--i': 4 }}>
                            Whole route in this order: <b>{fmtDuration(route.durationS)}</b> · {fmtDistance(route.distanceM)}
                            <span>Driving time from the starting point, not counting time at stops. Times are as if you leave now.</span>
                        </div>
                    </>
                ) : (
                    <div className="cq-note cq-rise" style={{ '--i': 2 }}>We couldn’t calculate the route just now, but your trip is ready. Open it to see everyone on the live map.</div>
                )}

                <ol className="cq-tl cq-rise" style={{ '--i': 4 }}>
                    {points.map((p, k) => {
                        const leg = k > 0 ? legInto(k) : null;
                        return (
                            <li key={p.key} className={p.kind}>
                                {leg && <span className="cq-leg">{fmtDuration(leg.durationS)} · {fmtDistance(leg.distanceM)}</span>}
                                <span className="cq-tl-dot" aria-hidden="true">{p.n ?? ''}</span><b>{p.name}</b>
                            </li>
                        );
                    })}
                </ol>

                {failed.length > 0 && <div className="cq-alert" role="alert">These stops could not be saved: {failed.join(', ')}. You can add them again from the trip page.</div>}

                <div className="cq-codecard cq-rise" style={{ '--i': 5 }}>
                    <small>Share this code with your group</small>
                    <b aria-label={`Trip code ${trip.code.split('').join(' ')}`}>{trip.code}</b>
                    <div className="cq-code-btns">
                        <Button variant="ghost" onClick={copy}>{copied ? 'Copied ✓' : 'Copy code'}</Button>
                        {canShare && <Button variant="ghost" onClick={share}>Share…</Button>}
                    </div>
                </div>

                <div className="cq-bar cq-rise" style={{ '--i': 6 }}>
                    <Link to={`/trip/${trip.id}`} viewTransition className="cq-btn cq-btn-primary cq-btn-block">Open trip</Link>
                </div>
            </div>
        </div>
    );
}