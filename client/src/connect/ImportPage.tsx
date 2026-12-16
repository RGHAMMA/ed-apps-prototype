import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { FieldId, ImportPreview, Mapping } from '../../../shared/connect';
import { FIELD_LABEL, REQUIRED_FIELDS, SOURCE_LABEL } from '../../../shared/connect';
import { fmtDate, v1 } from './api';
import { useLoad } from './useLoad';
import StudentSearch from './StudentSearch';

const MATCH_LABEL: Record<string, string> = {
  state_id: 'State ID',
  local_id: 'Student ID',
  vendor_id: 'Remembered ID',
  name_dob: 'Name and birth date',
  name_grade: 'Name and grade',
  manual: 'Matched by hand',
  unmatched: 'Not matched',
  invalid: 'Missing data',
  skipped: 'Skipped',
};

export default function ImportPage({ onAuth }: { onAuth: () => void }) {
  const { id = '' } = useParams();
  const { data, error, setData } = useLoad(() => v1<ImportPreview>(`/imports/${id}`), [id], onAuth);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Mapping | null>(null);
  const navigate = useNavigate();

  const act = async (fn: () => Promise<ImportPreview | void>) => {
    setBusy(true);
    setActionError(null);
    try {
      const out = await fn();
      if (out) setData(out);
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="late">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  const open = data.status === 'preview';
  const roster = data.kind === 'roster';
  const st = data.stats;
  const mapping = draft ?? data.mapping;
  const changed = !!draft && JSON.stringify(draft) !== JSON.stringify(data.mapping);

  return (
    <>
      <p className="small"><Link to="/data">← Data</Link></p>
      <div className="page-head">
        <div>
          <p className="eyebrow">{roster ? 'Roster' : `${SOURCE_LABEL[data.kind as keyof typeof SOURCE_LABEL]} results`}</p>
          <h1>{data.filename}</h1>
        </div>
        {open && (
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => act(async () => { await v1(`/imports/${id}/discard`, { json: {} }); navigate('/data'); })}>
              Discard
            </button>
            <button className="btn primary" disabled={busy || changed} onClick={() => act(() => v1<ImportPreview>(`/imports/${id}/commit`, { json: {} }))}>
              {roster ? 'Save roster' : `Save ${st.matched} results`}
            </button>
          </div>
        )}
      </div>
      {actionError && <p className="late" role="alert">{actionError}</p>}
      {!open && <p className="notice">{data.status === 'committed' ? 'Saved. The dashboard now shows these results.' : 'This upload was discarded.'}</p>}
      {data.warnings.map((w) => (
        <p key={w} className="notice">{w}</p>
      ))}

      {roster ? (
        <section className="card">
          <h2>{open ? 'What this roster will do' : 'What this roster did'}</h2>
          <ul className="plain-list">
            <li>{st.schools} schools, {st.classes} classes</li>
            <li>{st.staff} staff (teachers and admins), {st.students} students</li>
            <li>{st.enrollments} class enrollments</li>
            {st.deactivated !== undefined && <li>{st.deactivated} people no longer in the roster were marked inactive</li>}
          </ul>
          {open && <p className="small muted">Saving replaces the class lists for these classes. Students and staff missing from users.csv are marked inactive and lose access.</p>}
        </section>
      ) : (
        <>
          <div className="status-grid">
            <section className="card"><p className="big-num">{st.rows}</p><p className="small muted">rows in the file</p></section>
            <section className="card"><p className="big-num ok">{st.matched}</p><p className="small muted">matched to a student</p></section>
            <section className="card"><p className={`big-num ${st.unmatched ? 'late' : ''}`}>{st.unmatched}</p><p className="small muted">not matched yet</p></section>
            <section className="card"><p className={`big-num ${st.invalid ? 'late' : ''}`}>{st.invalid}</p><p className="small muted">missing data</p></section>
          </div>
          <p className="small muted">
            Matched by:{' '}
            {Object.entries(st.byMatch)
              .filter(([k]) => !['unmatched', 'invalid'].includes(k))
              .map(([k, n]) => `${MATCH_LABEL[k] ?? k} ${n}`)
              .join(' · ') || 'none'}
          </p>

          {data.problems.length > 0 && (
            <section className="card">
              <h2>Rows to check</h2>
              <p className="small muted">Pick the right student, or skip the row. Rows you match by hand teach us this program's ID for next time.</p>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Row</th>
                      <th scope="col">Name in file</th>
                      <th scope="col">IDs in file</th>
                      <th scope="col">Subject · date</th>
                      <th scope="col">Status</th>
                      {open && <th scope="col">Fix</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.problems.map((p) => (
                      <tr key={p.rowNum}>
                        <td>{p.rowNum}</td>
                        <td>{p.name}</td>
                        <td className="small">{p.studentKey || '-'}</td>
                        <td className="small">{p.subject} · {fmtDate(p.testDate)}</td>
                        <td>{p.error ? <span className="late small">{p.error}</span> : <span className="tag">{MATCH_LABEL[p.match]}</span>}</td>
                        {open && (
                          <td>
                            {p.match !== 'invalid' && (
                              <div className="row">
                                <StudentSearch placeholder={`Match row ${p.rowNum}`} onPick={(h) => act(() => v1<ImportPreview>(`/imports/${id}/rows/${p.rowNum}`, { json: { studentId: h.id } }))} />
                                {p.match !== 'skipped' && (
                                  <button className="btn small" disabled={busy} onClick={() => act(() => v1<ImportPreview>(`/imports/${id}/rows/${p.rowNum}`, { json: { studentId: null } }))}>
                                    Skip
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="card">
            <div className="card-head">
              <h2>Columns</h2>
              {open && changed && (
                <div className="row">
                  <button className="btn small" onClick={() => setDraft(null)}>Undo</button>
                  <button className="btn small primary" disabled={busy} onClick={() => act(async () => { const out = await v1<ImportPreview>(`/imports/${id}/mapping`, { json: { mapping: draft } }); setDraft(null); return out; })}>
                    Apply and re-check
                  </button>
                </div>
              )}
            </div>
            <p className="small muted">How each column in the file is read. Required: {REQUIRED_FIELDS.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ')}, plus a score, percentile or level.</p>
            <table className="data-table mapping-table">
              <tbody>
                {data.fields.map((f: FieldId) => (
                  <tr key={f}>
                    <th scope="row">{FIELD_LABEL[f]}</th>
                    <td>
                      <select
                        aria-label={FIELD_LABEL[f]}
                        disabled={!open}
                        value={mapping[f] ?? ''}
                        onChange={(e) => setDraft({ ...mapping, [f]: e.target.value || null })}
                      >
                        <option value="">Not in this file</option>
                        {data.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {data.sample.length > 0 && (
            <section className="card">
              <h2>Sample of matched rows</h2>
              <table className="data-table">
                <tbody>
                  {data.sample.map((p) => (
                    <tr key={p.rowNum}>
                      <td>{p.rowNum}</td>
                      <td>{p.name}</td>
                      <td>→ {p.studentName}</td>
                      <td className="small muted">{MATCH_LABEL[p.match]}</td>
                      <td className="small">{p.subject} · {fmtDate(p.testDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}
