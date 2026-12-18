/** "Add this place?" card shown on the map while a search result is previewed as a pin. */
export default function PlaceConfirm({ pending, nextNumber, busy, onConfirm, onCancel }) {
    if (!pending) return null;
    const isStop = pending.kind === 'stop';
    return (
        <div className="confirm" role="dialog" aria-label="Confirm place">
            <div className="grow">
                <div className="small muted">{isStop ? `Add as stop ${nextNumber}?` : 'Set as destination?'}</div>
                <b>{pending.place.name}</b>
                {pending.place.detail && <div className="small muted">{pending.place.detail}</div>}
            </div>
            <div className="btn-row">
                <button onClick={onCancel} disabled={busy}>Cancel</button>
                <button className="primary" onClick={onConfirm} disabled={busy}>{busy ? 'Saving…' : 'Confirm'}</button>
            </div>
        </div>
    );
}