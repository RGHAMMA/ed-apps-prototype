import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DataStatus, ImportPreview, SourceId } from '../../../shared/connect';
import { SOURCE_IDS, SOURCE_LABEL } from '../../../shared/connect';
import { fmtDate, fmtDateTime, v1 } from './api';
import { useLoad } from './useLoad';

const KIND_LABEL = (k: 'roster' | SourceId) => (k === 'roster' ? 'Roster' : SOURCE_LABEL[k]);

export default function DataPage({ onAuth }: { onAuth: () => void }) {
  const { data, error } = useLoad(() => v1<DataStatus>('/data/status'), [], onAuth);
  const [kind, setKind] = useState<'auto' | 'roster' | SourceId>('auto');
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setUploadError(null);
    try {
      const list = await Promise.all([...files].map(async (f) => ({ name: f.name, text: await f.text() })));
      const preview = await v1<ImportPreview>('/imports', { json: { kind, files: list } });
      navigate(`/data/imports/${preview.id}`);
    } catch (e) {
      setUploadError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  if (error) return <p className="late">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data</h1>
          <p className="muted">Upload exports from your SIS and testing programs. Nothing is saved until you review it.</p>
        </div>
        <Link className="btn small" to="/data/audit">Access log</Link>
      </div>

      <section className="card">
        <h2>Upload files</h2>
        <div className="row upload-row">
          <label className="section-select">
            <span className="field-label">What is it?</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="auto">Detect automatically</option>
              <option value="roster">Roster (OneRoster CSV files)</option>
              {SOURCE_IDS.map((s) => (
                <option key={s} value={s}>{SOURCE_LABEL[s]} results</option>
              ))}
            </select>
          </label>
          <label className={`btn primary ${busy ? 'disabled' : ''}`}>
            {busy ? 'Reading…' : 'Choose files'}
            <input ref={input} type="file" accept=".csv,.txt,text/csv" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
          </label>
        </div>
        {uploadError && <p className="late" role="alert">{uploadError}</p>}
        <details className="small muted">
          <summary>Where do these files come from?</summary>
          <ul>
            <li><strong>Roster:</strong> a OneRoster CSV export from your SIS or ClassLink. Select orgs.csv, users.csv, classes.csv and enrollments.csv together (demographics.csv helps matching).</li>
            <li><strong>MAP Growth:</strong> MAP Reports, Data Export Scheduler, Comprehensive or Combined Data File (unzip it and upload the results CSV).</li>
            <li><strong>Star:</strong> a Star assessment data export from your Renaissance site.</li>
            <li><strong>i-Ready:</strong> the Diagnostic Results export for math or reading.</li>
            <li><strong>mCLASS:</strong> the DIBELS 8th Edition benchmark export from mCLASS reporting.</li>
            <li><strong>Amira:</strong> the benchmark assessment export from Amira's admin reports.</li>
          </ul>
          Column names differ between exports and years. If something isn't recognised, you can match the columns by hand on the next screen, and we remember it.
        </details>
      </section>

      <div className="status-grid">
        <section className="card">
          <h2>Roster</h2>
          <p className="big-num">{data.roster.students}</p>
          <p className="small muted">
            students · {data.roster.classes} classes · {data.roster.teachers} teachers · {data.roster.schools} schools
          </p>
          <p className="small">Updated {fmtDateTime(data.roster.lastImportAt)}</p>
        </section>
        {data.sources.map((s) => (
          <section className="card" key={s.source}>
            <h2>{s.label}</h2>
            <p className="big-num">{s.students}</p>
            <p className="small muted">students with results · {s.results} results</p>
            <p className="small">
              {s.lastImportAt ? <>Newest test {fmtDate(s.latestTestDate)} · uploaded {fmtDateTime(s.lastImportAt)}</> : <span className="muted">Not connected yet</span>}
            </p>
          </section>
        ))}
      </div>

      <section className="card">
        <h2>Recent uploads</h2>
        {!data.imports.length ? (
          <p className="muted small">Nothing uploaded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Uploaded</th>
                  <th scope="col">Type</th>
                  <th scope="col">File</th>
                  <th scope="col">By</th>
                  <th scope="col" className="num">Rows</th>
                  <th scope="col" className="num">Not matched</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.imports.map((i) => (
                  <tr key={i.id}>
                    <td>{fmtDateTime(i.createdAt)}</td>
                    <td>{KIND_LABEL(i.kind)}</td>
                    <td><Link to={`/data/imports/${i.id}`}>{i.filename}</Link></td>
                    <td>{i.createdBy}</td>
                    <td className="num">{i.kind === 'roster' ? (i.stats.students ?? 0) + (i.stats.staff ?? 0) : i.stats.rows}</td>
                    <td className="num">{i.kind === 'roster' ? '-' : i.stats.unmatched + i.stats.invalid}</td>
                    <td>{i.status === 'preview' ? <span className="tag tag-live">Needs review</span> : <span className="tag tag-good">Saved</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
