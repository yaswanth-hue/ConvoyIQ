import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTripController } from '../../controllers/useTripController.js';
import MapView from '../components/MapView.jsx';
import MemberList from '../components/MemberList.jsx';
import { RegroupBanners } from '../components/Alerts.jsx';
import Chat from '../components/Chat.jsx';
import { tripApi } from '../../models/tripApi.js';
import StopsPanel from '../components/StopsPanel.jsx';
import NavOverlay from '../components/NavOverlay.jsx';
import PlaceConfirm from '../components/PlaceConfirm.jsx';

const TABS = [['convoy', 'Convoy'], ['plan', 'Plan'], ['chat', 'Chat']];

export default function TripPage() {
  const { id } = useParams();
  const c = useTripController(Number(id));
  const { trip, sock, user } = c;
  const [tab, setTab] = useState('convoy');
  const [snap, setSnap] = useState(0); // phone sheet: 0 peek, 1 half, 2 full
  const [wasLive, setWasLive] = useState(false);
  const dragY = useRef(0);
  const [ask, setAsk] = useState(null); // trip status waiting for confirmation
  const dialog = useRef(null);
  useEffect(() => { if (ask) dialog.current?.showModal(); }, [ask]);

  useEffect(() => {
    document.documentElement.classList.add('cq-dark');
    return () => document.documentElement.classList.remove('cq-dark');
  }, []);
  useEffect(() => { if (sock.joined) setWasLive(true); }, [sock.joined]);
  // get the sheet out of the way when the next step happens on the map
  useEffect(() => { if (c.pending || c.mode !== 'none' || c.navOn) setSnap(0); }, [c.pending, c.mode, c.navOn]);

  if (c.loadErr) return <div className="cq-tp-msg"><p role="alert">{c.loadErr}</p><Link to="/">Back to trips</Link></div>;
  if (!trip) return <div className="cq-tp-msg" role="status">Loading trip…</div>;

  const conn = sock.joined ? ['on', 'Live'] : wasLive ? ['retry', 'Reconnecting…'] : ['retry', 'Connecting…'];
  const moveSheet = (e) => {
    const dy = e.detail ? e.clientY - dragY.current : 0;
    setSnap((s) => (dy < -30 ? Math.min(s + 1, 2) : dy > 30 ? Math.max(s - 1, 0) : (s + 1) % 3));
  };
  const share = () => (navigator.share
    ? navigator.share({ title: trip.name, text: `Join my convoy on ConvoyIQ with code ${trip.code}` }).catch(() => { })
    : c.copyCode());

  return (
    <div className="trip cq-tp">
      <div className={`map-wrap${c.navOn ? ' navigating' : ''}`}>
        <MapView
          people={c.people} selfId={user.id} leaderId={sock.state?.leaderId} primary={sock.primary}
          stops={trip.stops} destination={c.destination} myRoute={sock.myRoute} regroups={sock.regroups}
          mode={c.mode} onMapClick={c.onMapClick} recenterKey={c.recenterKey}
          rally={sock.rally} pending={c.pending?.place ? c.pending : null} myPos={c.myPos} navView={c.navOn ? c.navView : 'off'}
          navLine={c.nav.ahead} onUserMove={c.onUserMove} onRemoveStop={c.deleteStop}
        />
        <div className="map-top">
          <Link to="/" aria-label="Back to trips">←</Link>
          <b>{trip.name}</b>
          <span className={`conn ${conn[0]}`} role="status">{conn[1]}</span>
        </div>
        {!c.navOn && <button className="recenter" onClick={c.recenter} aria-label="Recenter map" title="Recenter map">◎</button>}
        <RegroupBanners regroups={sock.regroups} selfId={user.id} rally={sock.rally} />
        <NavOverlay
          on={c.navOn} canStart={!!(c.destination || trip.stops.length)} view={c.navView} setView={c.setNavView}
          onStart={c.startNav} onExit={c.exitNav} nav={c.nav} hasPos={!!c.myPos} geoError={c.geoError}
          people={c.people} selfId={user.id} hidden={!!c.pending}
        />
        <PlaceConfirm
          pending={c.pending} nextNumber={trip.stops.length + 1} busy={c.saving}
          onConfirm={c.confirmPending} onCancel={c.cancelPending}
        />
        {c.mode !== 'none' && <div className="mode-hint">Tap the map to place the {c.mode === 'stop' ? 'stop' : 'destination'}</div>}
      </div>

      <aside className={`sheet snap-${snap}`} aria-label="Trip panel">
        <button className="grab" aria-label="Resize trip panel" onClick={moveSheet}
          onPointerDown={(e) => { dragY.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }} />
        <div className="actions">
          <button className={c.sharing ? 'stop' : 'primary'} onClick={c.toggleSharing} disabled={!sock.joined}>
            {c.sharing ? 'Stop sharing' : 'Share my location'}
          </button>
        </div>
        <div className="tabs" role="tablist">
          {TABS.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key}
              onClick={() => { setTab(key); setSnap((s) => s || 1); }}>{label}</button>
          ))}
        </div>

        <div className="body" onFocus={(e) => { if (e.target.tagName === 'INPUT') setSnap(2); }}>
          {c.geoError && <div className="error" role="alert">{c.geoError}</div>}
          {sock.error && <div className="error" role="alert">{sock.error}</div>}
          {c.myRegroup && <div className="banner mine">Head to {c.myRegroup.target.name} (route drawn in orange).</div>}
          {c.notice && <button className="notice" onClick={() => c.setNotice('')}>{c.notice} ✕</button>}

          <div hidden={tab !== 'convoy'}>
            <section className="card invite">
              <div><div className="sub">Trip code</div><div className="code">{trip.code}</div></div>
              <button onClick={share}>Invite</button>
            </section>
            {c.isOwner && (
              <div className="btn-row">
                <button disabled={trip.status === 'active'} onClick={() => setAsk('active')}>Start trip</button>
                <button disabled={trip.status === 'ended'} onClick={() => setAsk('ended')}>End trip</button>
              </div>
            )}
            <MemberList state={sock.state} tripMembers={trip.members} selfId={user.id} primary={sock.primary} />
            {c.sharing && <p className="sub">Keep this screen on while driving. Phones pause GPS when the screen locks.</p>}
          </div>
          <div hidden={tab !== 'plan'}>
            <StopsPanel
              stops={trip.stops} destination={c.destination} isOwner={c.isOwner} bias={c.searchBias}
              onPick={c.pickPlace} onDelete={c.deleteStop}
              onReorder={(ids) => tripApi.reorderStops(trip.id, ids).catch((e) => c.setNotice(e.message))}
            />
          </div>
          <div hidden={tab !== 'chat'}>
            <button onClick={c.toggleSpeak} disabled={!c.canSpeak}>{c.speakOn ? '🔊 Spoken alerts on' : '🔇 Spoken alerts off'}</button>
            <Chat tripId={trip.id} selfId={user.id} messages={sock.messages} events={sock.events} primary={sock.primary} visible={tab === 'chat' && snap > 0} />
          </div>
        </div>
      </aside>

      {ask && (
        <dialog ref={dialog} className="confirm-trip" aria-labelledby="ask-title" onClose={() => setAsk(null)}>
          <h3 id="ask-title">{ask === 'active' ? 'Start this trip?' : 'End this trip?'}</h3>
          <p>{ask === 'active' ? `${trip.name} will be marked as started for everyone.` : `${trip.name} will be marked as ended for everyone.`}</p>
          <div className="btn-row">
            <button onClick={() => dialog.current.close()}>Cancel</button>
            <button className={ask === 'active' ? 'primary' : 'danger'} onClick={() => { c.setStatus(ask); dialog.current.close(); }}>
              {ask === 'active' ? 'Start trip' : 'End trip'}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}