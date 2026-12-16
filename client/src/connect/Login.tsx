import { useEffect, useState } from 'react';
import type { AuthConfig } from '../../../shared/connect';
import { ROLE_LABEL } from '../../../shared/connect';
import { v1 } from './api';

export default function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [cfg, setCfg] = useState<AuthConfig | null>(null);
  const [error, setError] = useState<string | null>(() => {
    const p = new URLSearchParams(window.location.search).get('signin');
    return p ? (p === 'failed' ? 'Sign-in failed. Please try again.' : p) : null;
  });
  useEffect(() => {
    v1<AuthConfig>('/auth/config').then(setCfg, (e) => setError(e.message));
  }, []);

  const devLogin = async (email: string) => {
    try {
      await v1('/auth/dev-login', { json: { email } });
      window.history.replaceState(null, '', window.location.pathname);
      onSignedIn();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="login-wrap">
      <div className="card login-card">
        <h1>Sign in to Ed Apps</h1>
        <p className="muted">Use your district Google or Microsoft account.</p>
        {error && <p className="late" role="alert">{error}</p>}
        <div className="login-buttons">
          {cfg?.providers.includes('google') && (
            <a className="btn primary big" href="/api/v1/auth/start/google">Sign in with Google</a>
          )}
          {cfg?.providers.includes('microsoft') && (
            <a className="btn primary big" href="/api/v1/auth/start/microsoft">Sign in with Microsoft</a>
          )}
          {cfg && !cfg.providers.length && !cfg.devLogin && (
            <p className="notice">Sign-in isn't set up on this server yet. See docs/deploy-ubuntu.md.</p>
          )}
        </div>
        {cfg?.devLogin && (
          <>
            <h2 style={{ marginTop: 20 }}>Demo sign-in</h2>
            <p className="small muted">For the sample district only. Pick someone to see what they would see.</p>
            <ul className="plain-list dev-users">
              {cfg.devUsers?.map((u) => (
                <li key={u.email}>
                  <button className="link-btn" onClick={() => devLogin(u.email)}>{u.name.trim() || u.email}</button>
                  <span className="muted small"> · {ROLE_LABEL[u.role]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
