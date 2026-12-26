import { useState } from 'react';
import PlaceSearch from './PlaceSearch.jsx';

export default function StopsPanel({ stops, destination, isOwner, onPick, onDelete, onReorder, bias }) {
  const [changing, setChanging] = useState(false);
  const move = (i, step) => {
    const ids = stops.map((s) => s.id);
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    onReorder(ids);
  };
  return (
    <section className="card plan">
      <h3>Stops</h3>
      <PlaceSearch placeholder="Add a stop" bias={bias} clearOnSelect onSelect={(p) => onPick('stop', p)} />
      <ol>
        {stops.map((s, i) => (
          <li key={s.id}>
            <span><b>{i + 1}.</b> {s.name}</span>
            <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${s.name} up`}>↑</button>
            <button onClick={() => move(i, 1)} disabled={i === stops.length - 1} aria-label={`Move ${s.name} down`}>↓</button>
            <button className="danger" onClick={() => onDelete(s.id)} aria-label={`Remove ${s.name}`}>✕</button>
          </li>
        ))}
      </ol>
      <h3>Destination</h3>
      <div className="dest">
        <span>🏁 {destination ? (destination.name || 'Destination set') : 'Not set yet'}</span>
        {isOwner && destination && <button onClick={() => setChanging((v) => !v)}>{changing ? 'Cancel' : 'Change'}</button>}
      </div>
      {isOwner && (changing || !destination) && (
        <PlaceSearch placeholder="Search destination" bias={bias} clearOnSelect
          onSelect={(p) => { setChanging(false); onPick('destination', p); }} />
      )}
    </section>
  );
}