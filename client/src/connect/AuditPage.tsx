import { Link } from 'react-router-dom';
import type { AuditEntry } from '../../../shared/connect';
import { fmtDateTime, v1 } from './api';
import { useLoad } from './useLoad';

const ACTION: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.logout': 'Signed out',
  'auth.denied': 'Sign-in refused',
  'view.class': 'Viewed class',
  'view.student': 'Viewed student',
  'view.overview': 'Viewed school overview',
  'import.upload': 'Uploaded file',
  'import.remap': 'Changed column mapping',
  'import.match': 'Matched a row',
  'import.commit': 'Saved upload',
  'import.discard': 'Discarded upload',
};

export default function AuditPage({ onAuth }: { onAuth: () => void }) {
  const { data, error } = useLoad(() => v1<AuditEntry[]>('/audit'), [], onAuth);
  if (error) return <p className="late">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  return (
    <>
      <p className="small"><Link to="/data">← Data</Link></p>
      <h1>Access log</h1>
      <p className="muted">Who signed in, viewed student records, or changed data. Newest 200 entries.</p>
      <section className="card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">What</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {data.map((a, i) => (
                <tr key={i}>
                  <td>{fmtDateTime(a.at)}</td>
                  <td>{a.who}</td>
                  <td>{ACTION[a.action] ?? a.action}</td>
                  <td className="small muted">{[a.target, a.detail].filter(Boolean).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
