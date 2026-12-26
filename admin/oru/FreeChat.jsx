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
        show('Switched to GrexLabs. You can revoke your old key in OpenRouter.');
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
        <strong>Free AI · {free.provider}</strong>
        <small>Ready to chat</small>
      </div>
      <p>
        {free.model} works online even when your computer is off.{' '}
        {free.connected
          ? 'Your OpenRouter account is connected.'
          : 'No API key or additional sign-in needed.'}{' '}
        Free usage limits may apply.
      </p>
      <div className="row">
        <a href="#ai" className="btn primary">
          Open ORU AI
        </a>
        <a className="btn" href="#marketing">
          Marketing Studio
        </a>
      </div>
      <small>
        {free.provider} and its model provider receive your prompt, recent messages in this chat and any
        document text you choose to share. Avoid confidential information.
      </small>
      {message && <p role="alert">{message}</p>}
      {free.connected ? (
        <div className="row">
          <button disabled={busy} onClick={() => act('disconnect')}>
            Disconnect and use GrexLabs
          </button>
          <a
            className="link"
            href="https://openrouter.ai/settings/keys"
            target="_blank"
            rel="noreferrer"
          >
            Manage keys
          </a>
        </div>
      ) : (
        <details>
          <summary>Optional · Use OpenRouter instead</summary>
          <p>
            Connect your OpenRouter account for Nemotron 3.5 Lightning Free. ORU uses only free models
            and stores the access key encrypted on the server.
          </p>
          <button disabled={busy} onClick={() => act('start')}>
            {busy ? 'Connecting…' : 'Connect OpenRouter'} <ArrowUpRight />
          </button>
        </details>
      )}
    </section>
  );
}
