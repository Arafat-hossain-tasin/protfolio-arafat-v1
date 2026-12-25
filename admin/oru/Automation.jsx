import { Play, ToggleRight, ToggleLeft } from 'lucide-react';
import { endpoint, Collection } from './Records';
export function Runs({ runs, save, notify }) {
  const decide = (id, decision) =>
    save('oru/actions/decision/' + id, { decision }, 'POST').catch((e) => notify(e.message));
  return (
    <section className="panel">
      <h2>Execution history</h2>
      {!runs.length && <p>Runs and approval requests will appear here.</p>}
      {runs.map((r) => (
        <div className="line between" key={r.id}>
          <div>
            <b>{r.title}</b> · {r.status}
            <p>
              {r.action} · {r.detail}
            </p>
            <small>{new Date(r.time).toLocaleString()}</small>
            {r.error && <p role="alert">{r.error}</p>}
          </div>
          {r.status === 'Pending' && (
            <div className="row">
              <button onClick={() => decide(r.id, 'Approve')}>Approve</button>
              <button onClick={() => decide(r.id, 'Reject')}>Reject</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
export function Automation(ctx) {
  const { data, save, notify, render } = ctx;
  const report = (e) => notify(e.message);
  return (
    <div className="stack">
      <Collection
        {...ctx}
        type="workflow"
        render={(w) => (
          <div className="flow" key={w.id}>
            {render(w)}
            <div className="between">
              <small>
                {w.action} · {w.approval ? 'Approval required' : 'Automatic'}
              </small>
              <div className="row">
                <button onClick={() => save(endpoint(w), { ...w, enabled: !w.enabled }).catch(report)}>
                  {w.enabled ? <ToggleRight /> : <ToggleLeft />}
                  {w.enabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  disabled={!w.enabled}
                  onClick={() => save('oru/actions/run/' + w.id, {}, 'POST').catch(report)}
                >
                  <Play />
                  Run
                </button>
              </div>
            </div>
          </div>
        )}
      >
        <p>
          Local workflows can notify you or create a task or note. Editing a rule cancels its pending
          approvals. n8n is disconnected.
        </p>
      </Collection>
      <Runs {...ctx} runs={data.runs} />
    </div>
  );
}
