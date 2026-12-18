import { colorFor, fmtDistance, fmtDuration, kmh } from '../../utils/format.js';

export default function MemberList({ state, tripMembers, selfId, primary }) {
  const reporting = state?.members ?? [];
  const reportingIds = new Set(reporting.map((m) => m.userId));
  const silent = tripMembers.filter((m) => !reportingIds.has(m.id));
  const g = state?.groupEta;
  const slowest = g ? reporting.find((m) => m.userId === g.slowestUserId) : null;

  return (
    <section className="card">
      <h3>Convoy</h3>
      {g && (
        <div className="group-eta">
          Everyone reaches their next point within <b>{fmtDuration(g.maxS)}</b>
          {g.spreadS >= 60 && <> · spread <b>{fmtDuration(g.spreadS)}</b></>}
          {slowest && <> · last: <b>{slowest.name}</b></>}
        </div>
      )}
      <ul className="members">
        {reporting.map((m) => {
          const behind = m.status === 'ok' && m.flags?.[primary];
          const speed = kmh(m.speed);
          return (
            <li key={m.userId}>
              <span className="dot" style={{ background: colorFor(m.userId) }} />
              <div className="grow">
                <div className="row">
                  <b>{m.name}{m.userId === selfId ? ' (you)' : ''}</b>
                  {m.userId === state.leaderId && <span className="chip lead">leader</span>}
                  {m.status === 'lost' && <span className="chip lost">no signal</span>}
                  {behind && <span className="chip behind">behind</span>}
                  {m.status === 'ok' && !behind && <span className="chip ok">with convoy</span>}
                </div>
                <div className="sub">
                  {m.gapM != null && <>gap {fmtDistance(m.gapM)} · </>}
                  {speed != null && <>{speed} km/h · </>}
                  {m.eta
                    ? <>{m.eta.source === 'estimate' ? '~' : ''}{fmtDuration(m.eta.etaS)} to {m.eta.target.name}</>
                    : m.target ? <>heading to {m.target.name}</> : <>no target</>}
                </div>
                {m.status === 'ok' && m.userId !== state.leaderId && (
                  <div className="sub flags">
                    <span className={m.flags.fixed ? 'on' : ''}>fixed {m.flags.fixed ? '●' : '○'}</span>
                    <span className={m.flags.window ? 'on' : ''}>window {m.flags.window ? '●' : '○'}</span>
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {silent.map((m) => (
          <li key={m.id} className="silent">
            <span className="dot" style={{ background: '#94a3b8' }} />
            <div className="grow"><b>{m.name}{m.id === selfId ? ' (you)' : ''}</b><div className="sub">not sharing location yet</div></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
