import { Link, useParams } from 'react-router-dom';
import { useTripController } from '../../controllers/useTripController.js';
import MapView from '../components/MapView.jsx';
import MemberList from '../components/MemberList.jsx';
import Alerts, { RegroupBanners } from '../components/Alerts.jsx';
import StopsPanel from '../components/StopsPanel.jsx';
import NavOverlay from '../components/NavOverlay.jsx';
import PlaceConfirm from '../components/PlaceConfirm.jsx';
import VoiceControl from '../components/VoiceControl.jsx';

export default function TripPage() {
  const { id } = useParams();
  const c = useTripController(Number(id));
  const { trip, sock, user } = c;

  if (c.loadErr) return <div className="center"><div className="card"><div className="error">{c.loadErr}</div><Link to="/">Back to trips</Link></div></div>;
  if (!trip) return <div className="center muted">Loading…</div>;

  return (
    <div className="trip">
      <div className={`map-wrap${c.navOn ? ' navigating' : ''}`}>
        <MapView
          people={c.people} selfId={user.id} leaderId={sock.state?.leaderId} primary={sock.primary}
          stops={trip.stops} destination={c.destination} myRoute={sock.myRoute} regroups={sock.regroups}
          mode={c.mode} onMapClick={c.onMapClick} recenterKey={c.recenterKey}
          rally={sock.rally} pending={c.pending?.place ? c.pending : null} myPos={c.myPos} navView={c.navOn ? c.navView : 'off'}
          navLine={c.nav.ahead} onUserMove={c.onUserMove} onRemoveStop={c.deleteStop}
        />
        <div className="map-top">
          <Link to="/">←</Link>
          <b>{trip.name}</b>
          <span className="chip">{trip.status}</span>
          <span className={`conn ${sock.joined ? 'on' : ''}`}>{sock.joined ? 'live' : sock.connected ? 'joining…' : 'offline'}</span>
        </div>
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
        {c.mode !== 'none' && <div className="mode-hint">Click the map to place the {c.mode === 'stop' ? 'stop' : 'destination'}</div>}
      </div>

      <aside className="side">
        <section className="card">
          <div className="row between">
            <div>
              <div className="muted small">Trip code</div>
              <div className="code">{trip.code}</div>
            </div>
            <button onClick={c.copyCode}>Copy</button>
          </div>
          <button className={c.sharing ? 'danger' : 'primary'} onClick={c.toggleSharing} disabled={!sock.joined}>
            {c.sharing ? 'Stop sharing my location' : 'Share my location'}
          </button>
          {c.sharing && <div className="muted small">Keep this screen on while driving: phones pause GPS when the screen locks.</div>}
          {c.geoError && <div className="error">{c.geoError}</div>}
          {sock.error && <div className="error">{sock.error}</div>}
          {c.myRegroup && <div className="banner mine small">Head to {c.myRegroup.target.name} (route drawn in orange).</div>}
          <div className="btn-row">
            <VoiceControl onCommand={c.runVoice} />
            <button onClick={c.toggleSpeak} disabled={!c.canSpeak}>{c.speakOn ? '🔊 Alerts on' : '🔇 Alerts off'}</button>
            <button onClick={c.recenter}>Recenter</button>
          </div>
          {c.isOwner && (
            <div className="btn-row">
              <button disabled={trip.status === 'active'} onClick={() => c.setStatus('active')}>Start trip</button>
              <button disabled={trip.status === 'ended'} onClick={() => c.setStatus('ended')}>End trip</button>
            </div>
          )}
          {c.notice && <div className="notice" onClick={() => c.setNotice('')}>{c.notice}</div>}
        </section>

        <StopsPanel
          stops={trip.stops} destination={c.destination} isOwner={c.isOwner}
          mode={c.mode} setMode={c.setMode} stopName={c.stopName} setStopName={c.setStopName}
          canAddHere={c.canAddHere} onAddHere={c.addStopHere} onDelete={c.deleteStop}
          onPick={c.pickPlace} onClearDestination={c.clearDestination} bias={c.searchBias}
        />

        <MemberList state={sock.state} tripMembers={trip.members} selfId={user.id} primary={sock.primary} />
        <Alerts events={sock.events} primary={sock.primary} />
      </aside>
    </div>
  );
}