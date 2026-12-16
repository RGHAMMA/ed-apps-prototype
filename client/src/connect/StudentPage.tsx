import { Link, useParams } from 'react-router-dom';
import type { StudentProfile } from '../../../shared/connect';
import { SOURCE_LABEL, SUBJECT_LABEL } from '../../../shared/connect';
import { RiskBadge } from '../components/RiskBadge';
import { fmtDate, gradeName, ordinal, v1 } from './api';
import { useLoad } from './useLoad';

export default function StudentPage({ onAuth }: { onAuth: () => void }) {
  const { id = '' } = useParams();
  const { data: s, error } = useLoad(() => v1<StudentProfile>(`/students/${id}`), [id], onAuth);
  if (error) return <p className="late">{error}</p>;
  if (!s) return <p className="muted">Loading…</p>;
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{s.school} · {gradeName(s.grade)}</p>
          <h1>{s.name}</h1>
          <p className="muted small">
            {s.localId && <>Student ID {s.localId}</>}
            {s.stateId && <> · State ID {s.stateId}</>}
            {s.classes.length > 0 && (
              <>
                {' · '}
                {s.classes.map((c, i) => (
                  <span key={c.id}>
                    {i > 0 && ', '}
                    <Link to={`/classes/${c.id}`}>{c.title}</Link>
                  </span>
                ))}
              </>
            )}
          </p>
        </div>
      </div>

      <h2>Latest results</h2>
      {!s.latest.length && <p className="notice">No test results yet.</p>}
      <div className="latest-grid">
        {s.latest.map((x) => (
          <section className="card latest-card" key={`${x.source}:${x.subject}`}>
            <p className="eyebrow">{SUBJECT_LABEL[x.subject]} · {SOURCE_LABEL[x.source]}</p>
            <div className="row spread">
              <span className="big-num">{x.percentile !== null ? ordinal(x.percentile) : x.scaleScore ?? '-'}</span>
              <RiskBadge risk={x.level} />
            </div>
            <p className="small muted">
              {x.percentile !== null && 'National percentile · '}
              {x.scaleScore !== null && `Scale score ${x.scaleScore} · `}
              {fmtDate(x.testDate)}
            </p>
            {x.vendorLevel && <p className="small">{SOURCE_LABEL[x.source]} label: <strong>{x.vendorLevel}</strong></p>}
            {x.growth && <p className="small">Growth measure: {x.growth}</p>}
            {x.domains.length > 0 && (
              <table className="mini-table">
                <tbody>
                  {x.domains.map((d) => (
                    <tr key={d.name}>
                      <th scope="row">{d.name}</th>
                      <td>{d.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ))}
      </div>

      <section className="card">
        <h2>Every result, newest first</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Program</th>
                <th scope="col">Subject</th>
                <th scope="col">Window</th>
                <th scope="col" className="num">Scale score</th>
                <th scope="col" className="num">Percentile</th>
                <th scope="col">Level</th>
                <th scope="col">Program's label</th>
              </tr>
            </thead>
            <tbody>
              {s.timeline.map((x, i) => (
                <tr key={i}>
                  <td>{fmtDate(x.testDate)}</td>
                  <td>{SOURCE_LABEL[x.source]}</td>
                  <td>{SUBJECT_LABEL[x.subject]}</td>
                  <td>{x.term ?? '-'}</td>
                  <td className="num">{x.scaleScore ?? '-'}</td>
                  <td className="num">{x.percentile ?? '-'}</td>
                  <td><RiskBadge risk={x.level} /></td>
                  <td>{x.vendorLevel ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
