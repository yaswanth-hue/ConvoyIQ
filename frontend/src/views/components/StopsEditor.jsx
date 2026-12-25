import { useEffect, useRef, useState } from 'react';
import { fmtDistance, fmtDuration } from '../../utils/format.js';
import PlaceSearch from './PlaceSearch.jsx';

const Icon = ({ d }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/** Ordered list of intermediate stops with add, reorder and remove. The order is the order of travel. */
/** legs[i] is the leg arriving at stop i (from the previous point); shown so reordering visibly changes the times. */
export default function StopsEditor({ stops, legs = [], loading, onAdd, onRemove, onMove, max }) {
    const [adding, setAdding] = useState(false);
    const box = useRef(null);
    useEffect(() => { if (adding) box.current?.querySelector('input')?.focus(); }, [adding]);
    return (
        <div className="cq-field" ref={box}>
            <span className="cq-label">Stops along the way <em>optional</em></span>
            {stops.length > 0 && (
                <ol className="cq-stops">
                    {stops.map((s, i) => (
                        <li key={`${s.id}-${i}`} className="cq-stop">
                            <span className="cq-num" aria-hidden="true">{i + 1}</span>
                            <span className="cq-trip-main"><b>{s.name}</b>{s.detail && <small>{s.detail}</small>}{legs[i] && <small className={`cq-legtime${loading ? ' loading' : ''}`}>{fmtDuration(legs[i].durationS)} · {fmtDistance(legs[i].distanceM)} from previous</small>}</span>
                            <span className="cq-stop-btns">
                                <button type="button" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => onMove(i, -1)}><Icon d="M6 15l6-6 6 6" /></button>
                                <button type="button" aria-label={`Move ${s.name} down`} disabled={i === stops.length - 1} onClick={() => onMove(i, 1)}><Icon d="M6 9l6 6 6-6" /></button>
                                <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onRemove(i)}><Icon d="M6 6l12 12M18 6L6 18" /></button>
                            </span>
                        </li>
                    ))}
                </ol>
            )}
            {adding ? (
                <div className="cq-add">
                    <PlaceSearch placeholder="Search a stop" onSelect={(p) => { onAdd(p); setAdding(false); }} />
                    <button type="button" className="cq-link cq-plain" onClick={() => setAdding(false)}>Cancel</button>
                </div>
            ) : stops.length < max ? (
                <button type="button" className="cq-btn cq-btn-ghost cq-add-btn" onClick={() => setAdding(true)}>+ Add a stop</button>
            ) : <div className="cq-msg">You can add up to {max} stops.</div>}
            {!adding && stops.length === 0 && <div className="cq-msg">Add a lunch break, a fuel stop or a meeting point. Everyone is told when the group reaches it.</div>}
        </div>
    );
}