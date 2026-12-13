import { useEffect, useState } from 'react';
import type { StudentDetail } from '../../../shared/types';
import { api, fmtDate } from '../api';
import { ProgressChart } from './ProgressChart';
import { RiskBadge, RiskChange } from './RiskBadge';
import { FamilyLetterModal } from './FamilyLetterModal';

export function StudentDrawer({ studentId, onClose, onChanged }: { studentId: string; onClose: () => void; onChanged: () => void }) {
  const [s, setS] = useState<StudentDetail | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);

  const load = () => api<StudentDetail>(`/students/${studentId}`).then(setS);
  useEffect(() => {
    setS(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !letterOpen && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, letterOpen]);

  const fall = s?.mathScreenings?.find((r) => r.window === 'fall');
  const winter = s?.mathScreenings?.find((r) => r.window === 'winter');
  const rFall = s?.readingScreenings?.find((r) => r.window === 'fall');
  const rWinter = s?.readingScreenings?.find((r) => r.window === 'winter');
  const latest = winter ?? fall;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        {!s ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            <div className="drawer-head">
              <div>
                <h2 id="drawer-title">{s.name}</h2>
                <div className="muted small">
                  {s.className} · {s.school}
                </div>
                <div className="tags">
                  {s.iep && <span className="tag">IEP</span>}
                  {s.ell && <span className="tag">English learner</span>}
                  {s.accommodations.map((a) => (
                    <span key={a} className="tag tag-soft">{a}</span>
                  ))}
                </div>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close student profile">×</button>
            </div>

            <section className="next-step">
              <div className="eyebrow">Next step</div>
              <p>{s.nextStep}</p>
            </section>

            {s.subject === 'math' && latest && (
              <section>
                <h3>Screening</h3>
                <div className="kv">
                  <span>Fall {fall && `(${fmtDate(fall.date)})`}</span>
                  <span>{fall ? <><RiskBadge risk={fall.risk} /> {fall.percentCorrect}%</> : '—'}</span>
                  <span>Winter {winter && `(${fmtDate(winter.date)})`}</span>
                  <span>
                    {winter ? <><RiskBadge risk={winter.risk} /> {winter.percentCorrect}% {winter.source === 'live' && <span className="tag tag-live">Taken in this demo</span>}</> : 'Not taken yet'}
                  </span>
                </div>
                <h4>Skills {winter ? '(winter)' : '(fall)'}</h4>
                <div className="skillbars">
                  {s.focusDefs.map((f) => {
                    const v = latest.skills[f.id];
                    const before = winter && fall ? fall.skills[f.id] : undefined;
                    return (
                      <div key={f.id} className="skillbar-row">
                        <span className="skillbar-name">{f.name}</span>
                        <span className="skillbar-track" aria-hidden>
                          <span className={`skillbar-fill ${v < 50 ? 'gap' : v < 75 ? 'dev' : 'secure'}`} style={{ width: `${v ?? 0}%` }} />
                          {before !== undefined && <span className="skillbar-before" style={{ left: `${before}%` }} title={`Fall: ${before}`} />}
                        </span>
                        <span className="skillbar-val">{v ?? '—'}{before !== undefined && v !== undefined && <span className="muted small"> ({v - before >= 0 ? '+' : ''}{v - before})</span>}</span>
                      </div>
                    );
                  })}
                </div>
                {latest.misconceptions.length > 0 && (
                  <>
                    <h4>What the wrong answers suggest</h4>
                    <ul className="plain-list">
                      {latest.misconceptions.map((m) => <li key={m}>{m}</li>)}
                    </ul>
                  </>
                )}
              </section>
            )}

            {s.subject === 'reading' && (
              <section>
                <h3>Reading</h3>
                <div className="kv">
                  <span>Fall screener</span>
                  <span>{rFall ? <><RiskBadge risk={rFall.risk} /> {rFall.comprehension}% comprehension · {rFall.efficiencyWpm ?? '—'} wpm</> : '—'}</span>
                  <span>Winter screener</span>
                  <span>{rWinter ? <><RiskBadge risk={rWinter.risk} /> {rWinter.comprehension}% · {rWinter.efficiencyWpm ?? 'read-aloud used'}{rWinter.efficiencyWpm ? ' wpm' : ''}</> : 'Not taken yet'}</span>
                </div>
                {s.profileText ? (
                  <div className="profile-card">
                    <div className="eyebrow">Reader profile</div>
                    <strong>{s.profileText.title}</strong>
                    <p>{s.profileText.plain}</p>
                    <p className="small"><strong>In content classes:</strong> {s.profileText.helps}</p>
                  </div>
                ) : (
                  <p className="muted small">No component diagnostic. Only students flagged by the screener take it.</p>
                )}
                {s.components && (
                  <table className="mini-table">
                    <caption className="sr-only">Component diagnostic</caption>
                    <thead><tr><th>Component</th><th>Score</th><th>Benchmark</th></tr></thead>
                    <tbody>
                      <tr><td>Word recognition and decoding</td><td>{s.components.decoding}%</td><td>80%</td></tr>
                      <tr><td>Oral reading fluency</td><td>{s.components.fluencyWcpm} wcpm</td><td>120 wcpm</td></tr>
                      <tr><td>Vocabulary and morphology</td><td>{s.components.vocabulary}%</td><td>65%</td></tr>
                      <tr><td>Comprehension</td><td>{s.components.comprehension}%</td><td>65%</td></tr>
                    </tbody>
                  </table>
                )}
                {s.readingAttempts && s.readingAttempts.length > 0 && (
                  <>
                    <h4>Reading checks in this demo</h4>
                    {s.readingAttempts.map((a, i) => (
                      <div key={i} className="attempt">
                        <strong>{a.passageTitle}</strong> · {a.comprehension}% · {a.wpm ?? 'read-aloud'}{a.wpm ? ' wpm' : ''}
                        <div className="small">{a.teacherNote}</div>
                      </div>
                    ))}
                  </>
                )}
              </section>
            )}

            <section>
              <h3>Intervention</h3>
              {s.group ? (
                <>
                  <p>
                    <strong>{s.group.name}</strong> · {s.group.focusName} · {s.group.meets}
                  </p>
                  {s.fidelity && (
                    <p className="small">
                      Attended {s.fidelity.sessionsAttended} of {s.fidelity.sessionsHeld} sessions ({s.fidelity.sessionsHeld ? Math.round((100 * s.fidelity.sessionsAttended) / s.fidelity.sessionsHeld) : 0}%) · {s.fidelity.minutes} minutes of intervention
                    </p>
                  )}
                  {s.progress && <ProgressChart series={s.progress} analysis={s.progressAnalysis} />}
                  {s.progressAnalysis && s.progressAnalysis.trendSlope !== null && (
                    <p className="small muted">
                      Growing {s.progressAnalysis.trendSlope.toFixed(1)} a week; the goal needs {s.progressAnalysis.goalSlope.toFixed(1)}.
                      Decision rule: after 6 weekly checks, flag if the trend is below the goal line. The team decides, not the app.
                    </p>
                  )}
                </>
              ) : (
                <p className="muted">Not in an intervention group.</p>
              )}
            </section>

            <section className="drawer-actions">
              <button className="btn primary" onClick={() => setLetterOpen(true)}>Draft family letter</button>
              {s.parentReportSent && <span className="tag tag-good">Q2 family report sent ✓</span>}
            </section>
          </>
        )}
      </aside>
      {letterOpen && s && (
        <FamilyLetterModal studentId={s.id} onClose={() => setLetterOpen(false)} onSent={() => { load(); onChanged(); }} />
      )}
    </>
  );
}

export { RiskChange };
