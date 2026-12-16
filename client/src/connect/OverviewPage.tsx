import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Overview } from '../../../shared/connect';
import { SOURCE_LABEL, SUBJECT_LABEL } from '../../../shared/connect';
import { fmtDate, gradeName, v1 } from './api';
import { LevelBar, LevelLegend } from './LevelBar';
import { useLoad } from './useLoad';

export default function OverviewPage({ onAuth }: { onAuth: () => void }) {
  const { data, error } = useLoad(() => v1<Overview>('/overview'), [], onAuth);
  const [school, setSchool] = useState<string>('');
  if (error) return <p className="late">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  const schoolIds = [...new Set(data.rows.map((r) => r.schoolId))];
  const current = school || schoolIds[0] || '';
  const rows = data.rows.filter((r) => r.schoolId === current);
  const schoolName = rows[0]?.school;
  const stale = schoolName ? data.staleClasses.filter((c) => c.school === schoolName) : data.staleClasses;
  const grades = [...new Set(rows.map((r) => r.grade))];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>School overview</h1>
          <p className="muted">Share of students at each level on their latest result, by grade and test.</p>
        </div>
        {schoolIds.length > 1 && (
          <label className="section-select">
            <span className="field-label">School</span>
            <select value={current} onChange={(e) => setSchool(e.target.value)}>
              {schoolIds.map((id) => (
                <option key={id} value={id}>{data.rows.find((r) => r.schoolId === id)?.school}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!rows.length && <p className="notice">No test results yet.</p>}
      {rows.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{rows[0].school}</h2>
            <LevelLegend />
          </div>
          <div className="table-wrap">
            <table className="data-table overview-table">
              <thead>
                <tr>
                  <th scope="col">Grade</th>
                  <th scope="col">Test</th>
                  <th scope="col" style={{ width: '40%' }}>Levels</th>
                  <th scope="col" className="num">High risk</th>
                  <th scope="col" className="num">Some risk</th>
                  <th scope="col" className="num">Students</th>
                  <th scope="col">Latest test</th>
                </tr>
              </thead>
              <tbody>
                {grades.flatMap((g) =>
                  rows
                    .filter((r) => r.grade === g)
                    .map((r, i) => (
                      <tr key={`${g}-${r.source}-${r.subject}`} className={i === 0 ? 'group-start' : ''}>
                        <th scope="row">{i === 0 ? gradeName(g) : ''}</th>
                        <td>{SUBJECT_LABEL[r.subject]} · {SOURCE_LABEL[r.source]}</td>
                        <td><LevelBar counts={r.counts} /></td>
                        <td className="num">{r.counts.high_risk}</td>
                        <td className="num">{r.counts.some_risk}</td>
                        <td className="num">{r.counts.total}</td>
                        <td>{fmtDate(r.latestDate)}</td>
                      </tr>
                    )),
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="card">
        <h2>Classes with no recent results</h2>
        <p className="small muted">No test in the last {data.staleDays} days for anyone in the class.</p>
        {!stale.length ? (
          <p className="ok small">Every class has recent results.</p>
        ) : (
          <ul className="plain-list">
            {stale.map((c) => (
              <li key={c.id}>
                <Link to={`/classes/${c.id}`}>{c.title}</Link> <span className="muted small">· last result {fmtDate(c.lastDate)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
