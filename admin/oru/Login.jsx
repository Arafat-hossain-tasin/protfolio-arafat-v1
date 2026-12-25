import { useState } from 'react';
import { ArrowRight, ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { api, Brand, Busy, Icon } from './common';
import { Ink, WorkspaceGlobe } from './Scene';
export function Login({ configured }) {
  const [show, toggle] = useState(false),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  async function login(e) {
    e.preventDefault();
    wait(true);
    fail('');
    try {
      await api('auth/login', Object.fromEntries(new FormData(e.currentTarget)));
      location.replace('/admin' + location.hash);
    } catch (err) {
      fail(err.message);
      wait(false);
    }
  }
  return (
    <main className="entry">
      <Ink />
      <header className="between">
        <Brand />
        <a href="/">
          <ArrowLeft />
          Back to portfolio
        </a>
      </header>
      <div className="gate">
        <div className="art">
          <WorkspaceGlobe />
        </div>
        <form className="panel stack" onSubmit={login}>
          <div className="badge">
            <LockKeyhole />
          </div>
          <div>
            <h1>Welcome back</h1>
            <p>Sign in to your private ORU workspace.</p>
          </div>
          {!configured ? (
            <p className="alert">
              Owner setup required. Copy .env.example to .env in the project folder. Set ADMIN_EMAIL and
              a unique ADMIN_PASSWORD (12 or more characters, up to 72 bytes), then restart.
            </p>
          ) : (
            <>
              <label>
                Email address
                <div className="field">
                  <Mail />
                  <input
                    name="email"
                    autoComplete="username"
                    type="email"
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </label>
              <label>
                Password
                <div className="field">
                  <LockKeyhole />
                  <input
                    name="password"
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                  />
                  <Icon
                    label={show ? 'Hide password' : 'Show password'}
                    icon={show ? EyeOff : Eye}
                    onClick={() => toggle(!show)}
                  />
                </div>
              </label>
              {error && <div role="alert">{error}</div>}
              <button className="primary" disabled={busy}>
                {busy ? (
                  <Busy />
                ) : (
                  <>
                    Sign in <ArrowRight />
                  </>
                )}
              </button>
            </>
          )}
          <small className="row">
            <ShieldCheck />
            Owner access only
          </small>
        </form>
      </div>
    </main>
  );
}
