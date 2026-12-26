import { useState, useEffect } from 'react';
import { api } from './common';
import { ArrowUpRight } from 'lucide-react';

// The callback carries a single-use code. Only the backend can exchange it.
const params = new URLSearchParams(location.search);
let callback = null;
if (params.has('code') || params.has('error')) {
  callback = { code: params.get('code'), state: params.get('state') };
  history.replaceState(null, '', '/admin#settings');
}

export function FreeChat({ free, refresh }) {
  const [busy, setBusy] = useState(false);
  const [message, show] = useState('');
  async function act(action, body = {}) {
    setBusy(true);
    show('');
    try {
      const result = await api('oru/free/' + action, body);
      if (result.url) {
        location.assign(result.url);
        return;
      }
      await refresh();
      if (action === 'disconnect')
        show('Disconnected. You can revoke the key in your OpenRouter account.');
    } catch (error) {
      show(error.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!callback) return;
    const approval = callback;
    callback = null;
    if (approval.code && approval.state) act('finish', approval);
    else show('Sign-in cancelled. You can reconnect whenever you like.');
  }, []);
  return (
    <section className="stack setup">
      <div className="between">
        <strong>Free AI · OpenRouter</strong>
        <small>{free.connected ? 'Connected' : 'One-time setup'}</small>
      </div>
      <p>
        {free.model} works online even when your computer is off. ORU uses free requests only. Limits
        apply.
      </p>
      {!free.connected && (
        <p>
          Sign in to OpenRouter and approve ORU Workspace. Your access key stays encrypted on the server.
          No credit purchase required.
        </p>
      )}
      <small>
        OpenRouter and the model provider receive your prompts, recent messages and selected document
        text. The provider may keep them. Avoid confidential information.
      </small>
      {message && <p role="alert">{message}</p>}
      <div className="row">
        {free.connected ? (
          <>
            <a href="#ai" className="btn primary">
              Open ORU AI
            </a>
            <a className="btn" href="#marketing">
              Marketing Studio
            </a>
            <button disabled={busy} onClick={() => act('disconnect')}>
              Disconnect
            </button>
          </>
        ) : (
          <button className="primary" disabled={busy} onClick={() => act('start')}>
            {busy ? 'Connecting…' : 'Connect OpenRouter'} <ArrowUpRight />
          </button>
        )}
        <a className="link" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
          Manage keys
        </a>
      </div>
    </section>
  );
}
