import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import type { Me } from '../../../shared/connect';
import { ROLE_LABEL } from '../../../shared/connect';
import { AuthError, v1 } from './api';
import Login from './Login';
import Home from './Home';
import ClassPage from './ClassPage';
import StudentPage from './StudentPage';
import OverviewPage from './OverviewPage';
import DataPage from './DataPage';
import ImportPage from './ImportPage';
import AuditPage from './AuditPage';
import StudentSearch from './StudentSearch';

export default function ConnectApp() {
  const [me, setMe] = useState<Me | null | 'out'>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const load = useCallback(() => {
    v1<Me>('/me')
      .then(setMe)
      .catch((e) => (e instanceof AuthError ? setMe('out') : setError(e.message)));
  }, []);
  useEffect(load, [load]);
  const signedOut = useCallback(() => setMe('out'), []);

  if (error) return <p className="main">Couldn't reach the server: {error}</p>;
  if (me === null) return <p className="main muted">Loading…</p>;
  if (me === 'out') return <Login onSignedIn={load} />;

  const admin = me.role !== 'teacher';
  const signOut = async () => {
    await v1('/auth/logout', { json: {} }).catch(() => undefined);
    setMe('out');
    navigate('/');
  };

  return (
    <div className="app">
      {me.devLogin && (
        <div className="demo-banner" role="note">
          Demo sign-in is on. Use it only with the sample district, never with real student data.
        </div>
      )}
      <header className="topbar">
        <Link to="/" className="brand" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="brand-mark" aria-hidden>
            <svg viewBox="0 0 32 32" width="28" height="28"><rect width="32" height="32" rx="7" fill="#1b64be" /><path d="M8 22l6-6 4 4 6-8" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span>
            <strong>Ed Apps</strong>
            <span className="brand-sub">Every score, one screen</span>
          </span>
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end>{me.role === 'teacher' ? 'My classes' : 'Classes'}</NavLink>
          {admin && <NavLink to="/overview">School overview</NavLink>}
          {me.role === 'district_admin' && <NavLink to="/data">Data</NavLink>}
        </nav>
        <StudentSearch />
        <div className="user-box">
          <span className="small">
            <strong>{me.name}</strong>
            <span className="muted"> · {ROLE_LABEL[me.role]}</span>
          </span>
          <button className="btn small" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="main">
        <Routes>
          <Route index element={<Home me={me} />} />
          <Route path="classes/:id" element={<ClassPage onAuth={signedOut} />} />
          <Route path="students/:id" element={<StudentPage onAuth={signedOut} />} />
          {admin && <Route path="overview" element={<OverviewPage onAuth={signedOut} />} />}
          {me.role === 'district_admin' && <Route path="data" element={<DataPage onAuth={signedOut} />} />}
          {me.role === 'district_admin' && <Route path="data/imports/:id" element={<ImportPage onAuth={signedOut} />} />}
          {me.role === 'district_admin' && <Route path="data/audit" element={<AuditPage onAuth={signedOut} />} />}
          <Route path="*" element={<p>Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
      <footer className="footer small muted">
        <Link to="/prototype">Screener and reading prototype (synthetic data)</Link>
      </footer>
    </div>
  );
}
