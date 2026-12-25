import PlaceSearch from './PlaceSearch.jsx';
import Button from './ui/Button.jsx';

const target = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.5" /><circle cx="12" cy="12" r="8" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3" /></svg>;

/** Starting point: one tap for GPS, or search for a place. Once set it shows as a card with Change. */
export default function StartPicker({ start, onPick, onLocate, locating, locErr, error }) {
    return (
        <div className="cq-field">
            <span className="cq-label">Starting point</span>
            {start ? (
                <div className="cq-dest cq-startcard">
                    <span className="cq-pin" aria-hidden="true">{start.gps ? '◎' : '📍'}</span>
                    <span className="cq-trip-main"><b>{start.gps ? 'My location' : start.name}</b><small>{start.gps ? 'From your device’s GPS' : start.detail}</small></span>
                    <button type="button" className="cq-btn cq-btn-ghost cq-sm" onClick={() => onPick(null)}>Change</button>
                </div>
            ) : (
                <>
                    <Button type="button" variant="ghost" block loading={locating} onClick={onLocate}>{!locating && target}{locating ? 'Finding you…' : 'Use my current location'}</Button>
                    <span className="cq-or" aria-hidden="true">or search a place</span>
                    <PlaceSearch placeholder="Search a starting place" onSelect={onPick} />
                </>
            )}
            {locErr && !start && <div className="cq-msg err" role="alert">{locErr}</div>}
            {error && <div className="cq-msg err" role="alert">{error}</div>}
        </div>
    );
}