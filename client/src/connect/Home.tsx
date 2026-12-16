import { Link, Navigate } from 'react-router-dom';
import type { Me } from '../../../shared/connect';
import { gradeName } from './api';

export default function Home({ me }: { me: Me }) {
  // A teacher with one class goes straight to it: one click fewer.
  if (me.role === 'teacher' && me.classes.length === 1) return <Navigate to={`/classes/${me.classes[0].id}`} replace />;
  const schools = new Map(me.schools.map((s) => [s.id, s.name]));
  const bySchool = new Map<string, Me['classes']>();
  for (const c of me.classes) bySchool.set(c.schoolId, [...(bySchool.get(c.schoolId) ?? []), c]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{me.role === 'teacher' ? 'My classes' : 'Classes'}</h1>
          <p className="muted">Pick a class to see every student's latest scores from every program on one screen.</p>
        </div>
      </div>
      {!me.classes.length && (
        <div className="notice">
          {me.role === 'district_admin' ? (
            <>No classes yet. <Link to="/data">Upload your roster</Link> to get started.</>
          ) : (
            'No classes are linked to your account yet. Ask your district admin to check the roster.'
          )}
        </div>
      )}
      {[...bySchool.entries()].map(([schoolId, classes]) => (
        <section className="card" key={schoolId}>
          {bySchool.size > 1 || me.role !== 'teacher' ? <h2>{schools.get(schoolId) ?? 'Other'}</h2> : null}
          <ul className="class-list">
            {classes.map((c) => (
              <li key={c.id}>
                <Link to={`/classes/${c.id}`}>{c.title}</Link>
                <span className="muted small"> · {gradeName(c.grade)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
