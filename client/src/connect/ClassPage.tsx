import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ClassView } from '../../../shared/connect';
import { SOURCE_LABEL, SUBJECT_LABEL } from '../../../shared/connect';
import type { Risk } from '../../../shared/types';
import { fmtDate, gradeName, v1 } from './api';
import { ScoreCell } from './ScoreCell';
import { useLoad } from './useLoad';
import { LevelLegend } from './LevelBar';

type Filter = 'all' | 'below' | 'disagree';
const RANK: Record<Risk, number> = { high_risk: 0, some_risk: 1, on_track: 2 };

export default function ClassPage({ onAuth }: { onAuth: () => void }) {
  const { id = '' } = useParams();
  const { data, error } = useLoad(() => v1<ClassView>(`/classes/${id}`), [id], onAuth);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<string>('name');

  const rows = useMemo(() => {
    if (!data) return [];
    let r = data.rows;
    if (filter === 'below') r = r.filter((x) => x.belowAny);
    if (filter === 'disagree') r = r.filter((x) => x.disagree);
    if (sort !== 'name')
      r = [...r].sort((a, b) => {
        const sa = a.scores[sort];
        const sb = b.scores[sort];
        if (!sa || !sb) return sa ? -1 : sb ? 1 : 0;
        return (RANK[sa.level ?? 'on_track'] - RANK[sb.level ?? 'on_track']) || (sa.percentile ?? 0) - (sb.percentile ?? 0);
      });
    return r;
  }, [data, filter, sort]);

  if (error) return <p className="late">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  const below = data.rows.filter((r) => r.belowAny).length;
  const disagree = data.rows.filter((r) => r.disagree).length;
  const latest = data.rows.flatMap((r) => Object.values(r.scores)).reduce<string | null>((m, s) => (s && (!m || s.testDate > m) ? s.testDate : m), null);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{data.school} · {gradeName(data.grade)}</p>
          <h1>{data.title}</h1>
          <p className="muted small">
            {data.rows.length} students{data.teachers.length ? ` · ${data.teachers.join(', ')}` : ''} · newest result {fmtDate(latest)}
          </p>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <div className="segmented" role="group" aria-label="Show">
            <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All students ({data.rows.length})</button>
            <button className={filter === 'below' ? 'active' : ''} onClick={() => setFilter('below')}>Below benchmark on any test ({below})</button>
            <button className={filter === 'disagree' ? 'active' : ''} onClick={() => setFilter('disagree')}>Tests disagree ({disagree})</button>
          </div>
          <LevelLegend />
        </div>
        {filter === 'disagree' && (
          <p className="small muted">These students are on track on one test and high risk on another in the same subject. Worth a closer look before grouping.</p>
        )}
        {!data.columns.length ? (
          <p className="notice">No test results for this class yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table class-table">
              <thead>
                <tr>
                  <th scope="col">
                    <button className={`sort-btn ${sort === 'name' ? 'active' : ''}`} onClick={() => setSort('name')}>Student</button>
                  </th>
                  {data.columns.map((c) => (
                    <th scope="col" key={c.key}>
                      <button className={`sort-btn ${sort === c.key ? 'active' : ''}`} onClick={() => setSort(c.key)} title="Sort by need, highest first">
                        <span className="col-subject">{SUBJECT_LABEL[c.subject]}</span>
                        <span className="col-source">{SOURCE_LABEL[c.source]}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.studentId}>
                    <th scope="row">
                      <Link to={`/students/${r.studentId}`}>{r.name}</Link>
                      {r.disagree && <span className="tag tag-live" title="Tests disagree">Check</span>}
                    </th>
                    {data.columns.map((c) => (
                      <td key={c.key}><ScoreCell score={r.scores[c.key]} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted" style={{ marginTop: 10 }}>
          Each cell shows the latest result: level, national percentile and scale score. Hover for the program's own label and test date. Levels use each program's own benchmark where it gives one; otherwise below the 20th percentile is high risk and below the 40th is some risk.
        </p>
      </section>
    </>
  );
}
