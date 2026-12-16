import { Link, NavLink, Route, Routes, useSearchParams } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import MathScreener from './pages/MathScreener';
import ReadingCheck from './pages/ReadingCheck';
import TextSupport from './pages/TextSupport';
import { useTeachers } from './useTeachers';

export function useTeacherId(): [string, (id: string) => void] {
  const [params, setParams] = useSearchParams();
  const id = params.get('teacher') ?? localStorage.getItem('teacher') ?? 't-chen';
  const set = (next: string) => {
    localStorage.setItem('teacher', next);
    const p = new URLSearchParams(params);
    p.set('teacher', next);
    p.delete('section');
    setParams(p);
  };
  return [id, set];
}

export default function PrototypeApp() {
  const teachers = useTeachers();
  const [teacherId, setTeacherId] = useTeacherId();
  const teacher = teachers?.find((t) => t.id === teacherId);
  const q = `?teacher=${teacherId}`;

  return (
    <div className="app">
      <div className="demo-banner" role="note">
        Prototype with synthetic data only. Every student, teacher and school here is made up. No real student data.{' '}
        <Link to="/">Back to the data dashboard</Link>
      </div>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <svg viewBox="0 0 32 32" width="28" height="28"><rect width="32" height="32" rx="7" fill="#1b64be" /><path d="M8 22l6-6 4 4 6-8" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span>
            <strong>Ed Apps</strong>
            <span className="brand-sub">K-6 math screening · 6-12 reading support</span>
          </span>
        </div>
        <nav className="nav" aria-label="Main">
          <NavLink to={`/prototype${q}`} end>Dashboard</NavLink>
          <NavLink to={`/prototype/math${q}`}>K-6 math screener</NavLink>
          <NavLink to={`/prototype/reading${q}`}>6-12 reading check</NavLink>
          <NavLink to={`/prototype/text-support${q}`}>Text support</NavLink>
        </nav>
        <label className="teacher-switch">
          <span className="sr-only">Signed in as</span>
          <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} aria-label="Switch demo teacher">
            {teachers?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.role}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main className="main">
        {teachers && teacher ? (
          <Routes>
            <Route index element={<Dashboard teacher={teacher} />} />
            <Route path="math" element={<MathScreener teachers={teachers} teacher={teacher} />} />
            <Route path="reading" element={<ReadingCheck teachers={teachers} />} />
            <Route path="text-support" element={<TextSupport />} />
          </Routes>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </main>
    </div>
  );
}
