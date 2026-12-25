import { useState } from 'react';
import { api, Dialog } from './common';

export function ManageUsage() {
  return (
    <a className="link" target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
      Manage usage
    </a>
  );
}

export function ChatPlan({ plan, refresh }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  async function act(action, body = {}) {
    if (busy) return;
    setBusy(action);
    setError('');
    try {
      const result = await api('oru/chatgpt/' + action, body);
      if (result.url) return location.assign(result.url);
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }
  const confirm = () => act('confirm');
  return (
    <section className="setup stack plan">
      <div className="between">
        <strong>ChatGPT</strong>
        <ManageUsage />
      </div>
      {plan.connected ? (
        <>
          <p>Using ChatGPT plan {plan.email && ' · ' + plan.email}</p>
          {plan.models.length > 0 && (
            <label>
              Model
              <select
                value={plan.model}
                disabled={!!busy}
                onChange={(e) => act('model', { model: e.target.value })}
              >
                {plan.models.map((m) => (
                  <option value={m.slug} key={m.slug}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      ) : (
        <p>
          Use your ChatGPT plan for ORU chats, marketing drafts and growth reports on this computer.
          Prompts, conversation context and selected attachments go to OpenAI. Requests count toward your
          plan limits.
        </p>
      )}
      {(error || plan.problem) && <p role="alert">{error || plan.problem}</p>}
      <div className="row">
        <button className="plan-connect" disabled={!!busy} onClick={() => act('connect')}>
          {busy === 'connect'
            ? 'Opening ChatGPT…'
            : plan.connected
              ? 'Reconnect ChatGPT'
              : 'Continue with ChatGPT'}
        </button>
        {plan.connected && (
          <>
            <button disabled={!!busy} onClick={() => act('models')}>
              Refresh models
            </button>
            <button disabled={!!busy} onClick={() => act('disconnect')}>
              Disconnect
            </button>
          </>
        )}
      </div>
      {plan.first && (
        <Dialog title="You’re using your ChatGPT plan" close={confirm}>
          <div className="stack">
            <p>ORU shares your ChatGPT usage limits. You can review usage and manage access anytime.</p>
            <ManageUsage />
            <button className="primary" onClick={confirm}>
              Got it
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
