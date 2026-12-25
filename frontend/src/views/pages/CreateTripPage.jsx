import { useCreateTrip } from '../../controllers/useCreateTrip.js';
import { fmtDistance, fmtDuration } from '../../utils/format.js';
import { MAX_STOPS } from '../../utils/tripPlan.js';
import AppShell from '../components/AppShell.jsx';
import PlaceSearch from '../components/PlaceSearch.jsx';
import RouteEstimate from '../components/RouteEstimate.jsx';
import StartPicker from '../components/StartPicker.jsx';
import StopsEditor from '../components/StopsEditor.jsx';
import TripReady from '../components/TripReady.jsx';
import Button from '../components/ui/Button.jsx';
import TextField from '../components/ui/TextField.jsx';

export default function CreateTripPage() {
    const c = useCreateTrip();
    if (c.ready) {
        return <AppShell wide pageTitle="Trip created" title="Trip created" backTo="/"><TripReady {...c.ready} /></AppShell>;
    }
    const legs = c.plan.route?.legs?.length === c.stops.length + 1 ? c.plan.route.legs : []; // legs[i] arrives at point i + 1
    const lastLeg = legs[c.stops.length];
    return (
        <AppShell pageTitle="New trip" title="New trip" backTo="/">
            <form className="cq-create" onSubmit={c.create} noValidate>
                <div className="cq-rise" style={{ '--i': 0 }}>
                    <h1 className="cq-h1">Plan a trip</h1>
                    <p className="cq-sub">Choose where you start, add any stops in the order you will visit them, then pick the destination.</p>
                </div>
                {c.err && <div className="cq-alert" role="alert">{c.err}</div>}
                <div className="cq-rise" style={{ '--i': 1 }}>
                    <TextField label="Trip name" placeholder="Weekend ride to Nagarjuna Sagar" autoComplete="off" autoFocus maxLength={60}
                        value={c.name} onChange={(e) => c.setName(e.target.value)} onBlur={c.seeName} error={c.nameErr} />
                </div>
                <div className="cq-rise" style={{ '--i': 2 }}>
                    <StartPicker start={c.start} onPick={c.setStart} onLocate={c.locate} locating={c.locating} locErr={c.locErr} error={c.startErr} />
                </div>
                <div className="cq-rise" style={{ '--i': 3 }}>
                    <StopsEditor stops={c.stops} legs={legs} loading={c.plan.loading} max={MAX_STOPS} onAdd={c.addStop} onRemove={c.removeStop} onMove={c.moveStop} />
                </div>
                <div className="cq-field cq-rise" style={{ '--i': 4 }}>
                    <span className="cq-label">Final destination</span>
                    {c.dest ? (
                        <div className="cq-dest">
                            <span className="cq-pin" aria-hidden="true">📍</span>
                            <span className="cq-trip-main">
                                <b>{c.dest.name}</b>{c.dest.detail && <small>{c.dest.detail}</small>}
                                {lastLeg && <small className={`cq-legtime${c.plan.loading ? ' loading' : ''}`}>{fmtDuration(lastLeg.durationS)} · {fmtDistance(lastLeg.distanceM)} from previous</small>}
                            </span>
                            <button type="button" className="cq-btn cq-btn-ghost cq-sm" onClick={() => c.setDest(null)}>Change</button>
                        </div>
                    ) : <PlaceSearch placeholder="Search a place or address" onSelect={c.setDest} />}
                    {c.destErr && <div className="cq-msg err" role="alert">{c.destErr}</div>}
                </div>
                <div className="cq-rise" style={{ '--i': 5 }}>
                    <RouteEstimate plan={c.plan} stopCount={c.stops.length} />
                </div>
                <div className="cq-bar cq-rise" style={{ '--i': 6 }}>
                    <Button block loading={c.busy} type="submit">{c.busy ? c.step || 'Creating…' : 'Create trip'}</Button>
                </div>
            </form>
        </AppShell>
    );
}