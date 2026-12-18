import PlaceSearch from './PlaceSearch.jsx';

export default function StopsPanel({
  stops, destination, isOwner, mode, setMode, stopName, setStopName, canAddHere, onAddHere, onDelete,
  onPick, onClearDestination, bias,
}) {
  const toggle = (m) => setMode(mode === m ? 'none' : m);
  return (
    <section className="card">
      <h3>Plan</h3>
      <div className="sub">
        🏁 {destination ? (destination.name || 'Destination set') : 'No destination yet'}
        {!destination && <span className="warn-text"> (needed to pick the leader)</span>}
        {destination && isOwner && onClearDestination && <button className="link" onClick={onClearDestination}>remove</button>}
      </div>

      {onPick && (
        <>
          <PlaceSearch placeholder="Search a place to add as a stop" bias={bias} clearOnSelect onSelect={(p) => onPick('stop', p)} />
          {isOwner && <PlaceSearch placeholder="Search to set the destination" bias={bias} clearOnSelect onSelect={(p) => onPick('destination', p)} />}
        </>
      )}

      <ol className="stops">
        {stops.map((s, i) => (
          <li key={s.id}>
            <span><b>{i + 1}.</b> {s.name} <span className="muted small">({s.radiusM} m)</span></span>
            <button className="link" onClick={() => onDelete(s.id)} aria-label={`Remove ${s.name}`}>remove</button>
          </li>
        ))}
        {!stops.length && <li className="muted small">No stops. Add one below.</li>}
      </ol>

      <input value={stopName} onChange={(e) => setStopName(e.target.value)} placeholder="Stop name (optional)" />
      <div className="btn-row">
        <button className={mode === 'stop' ? 'primary' : ''} onClick={() => toggle('stop')}>
          {mode === 'stop' ? 'Click the map…' : 'Add stop on map'}
        </button>
        <button disabled={!canAddHere} onClick={onAddHere} title={canAddHere ? '' : 'Turn on location sharing first'}>
          Add stop here
        </button>
      </div>
      {isOwner && (
        <button className={mode === 'destination' ? 'primary' : ''} onClick={() => toggle('destination')}>
          {mode === 'destination' ? 'Click the map…' : 'Set destination on map'}
        </button>
      )}
    </section>
  );
}