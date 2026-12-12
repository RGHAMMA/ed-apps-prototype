import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DashboardData, InterventionGroup, ReaderProfileId, StudentRow, SuggestedGroup, TeacherSummary } from '../../../shared/types';
import { api, fmtDate } from '../api';
import { RiskBadge, RiskChange } from '../components/RiskBadge';
import { RiskBars } from '../components/RiskBars';
import { Sparkline } from '../components/ProgressChart';
import { StudentDrawer } from '../components/StudentDrawer';

export default function Dashboard({ teacher }: { teacher: TeacherSummary }) {
  const [params, setParams] = useSearchParams();
  const section = params.get('section') ?? '';
  const [data, setData] = useState<DashboardData | null>(null);
  const [openStudent, setOpenStudent] = useState<string | null>(null);
  const [tab, setTab] = useState<'students' | 'cards'>('students');

  const load = useCallback(() => {
    const q = section ? `?section=${section}` : '';
    return api<DashboardData>(`/dashboard/${teacher.id}${q}`).then(setData);
  }, [teacher.id, section]);

  useEffect(() => {
    setData(null);
    load();
    // Results appear as students finish, so refresh while the page is open.
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  if (!data) return <p className="muted">Loading dashboard…</p>;
  const names = new Map(data.students.map((s) => [s.id, s]));
  const isMath = data.subject === 'math';

  return (
    <div className="dashboard">
      <div className="page-head">
        <div>
          <h1>Welcome back, {teacher.name}</h1>
          <p className="muted">
            {teacher.role} · {teacher.school} · Demo date {fmtDate(data.today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </p>
        </div>
        {teacher.classes.length > 1 && (
          <label className="section-select">
            <span className="field-label">Showing</span>
            <select
              value={section}
              onChange={(e) => {
                const p = new URLSearchParams(params);
                if (e.target.value) p.set('section', e.target.value);
                else p.delete('section');
                setParams(p);
              }}
            >
              <option value="">All periods ({teacher.classes.length})</option>
              {teacher.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="week-h">
          <h2 id="week-h">This week</h2>
          <ol className="actions">
            {data.actions.map((a, i) => (
              <li key={i} className={`action action-${a.kind}`}>
                <div>
                  <div className="action-title">{a.title}</div>
                  <div className="muted small">{a.detail}</div>
                </div>
                {a.cta && (a.cta.to.startsWith('#') ? (
                  <a className="btn small" href={a.cta.to}>{a.cta.label}</a>
                ) : (
                  <Link className="btn small primary" to={a.cta.to}>{a.cta.label}</Link>
                ))}
              </li>
            ))}
          </ol>
        </section>

        <section className="card" aria-labelledby="deadlines-h">
          <h2 id="deadlines-h">Compliance tracker</h2>
          <p className="muted small">Example state rule pack, modeled on a K-3 numeracy law. Districts turn on their own state's rules.</p>
          <ul className="deadlines">
            {data.deadlines.map((d) => {
              const pct = d.total ? Math.round((100 * d.done) / d.total) : 100;
              const past = d.due < data.today;
              const complete = d.done >= d.total;
              return (
                <li key={d.label}>
                  <div className="deadline-top">
                    <span>{d.label}</span>
                    <span className={`small ${complete ? 'ok' : past ? 'late' : ''}`}>
                      {complete ? '✓ Complete' : `${past ? 'Was due' : 'Due'} ${fmtDate(d.due)}`}
                    </span>
                  </div>
                  <div className="meter" role="img" aria-label={`${d.done} of ${d.total} done`}>
                    <span style={{ width: `${pct}%` }} className={complete ? 'ok' : past ? 'late' : ''} />
                  </div>
                  <div className="muted small">{d.done} of {d.total}</div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="risk-h">
          <h2 id="risk-h">
            {data.risk.movedOutOfHighRisk > 0
              ? `${data.risk.movedOutOfHighRisk} student${data.risk.movedOutOfHighRisk === 1 ? '' : 's'} moved out of high risk since fall`
              : 'Risk levels, fall to now'}
          </h2>
          <p className="muted small">"Now" uses each student's winter result where they have one, and fall otherwise.</p>
          <RiskBars fall={data.risk.fall} current={data.risk.current} currentLabel="Now" />
        </section>

        <section className="card" aria-labelledby="screen-h">
          <h2 id="screen-h">{data.window.label}: {data.screening.done} of {data.screening.total} done</h2>
          <p className="muted small">Window {fmtDate(data.window.opens)} to {fmtDate(data.window.closes)}. Results appear here as students finish.</p>
          <div className="meter big" role="img" aria-label={`${data.screening.done} of ${data.screening.total} screened`}>
            <span style={{ width: `${(100 * data.screening.done) / Math.max(1, data.screening.total)}%` }} />
          </div>
          {data.screening.missing.length > 0 && (
            <>
              <div className="field-label">Still to screen</div>
              <div className="chips">
                {data.screening.missing.slice(0, 18).map((m) => (
                  <button key={m.id} className="chip" onClick={() => setOpenStudent(m.id)}>{m.name}</button>
                ))}
                {data.screening.missing.length > 18 && <span className="muted small">+{data.screening.missing.length - 18} more</span>}
              </div>
              <Link className="btn primary" to={isMath ? `/math?teacher=${teacher.id}` : `/reading?teacher=${teacher.id}`}>
                {isMath ? 'Launch math screener' : 'Launch reading check'}
              </Link>
            </>
          )}
        </section>
      </div>

      {data.flags.length > 0 && (
        <section className="card" id="flags" aria-labelledby="flags-h">
          <h2 id="flags-h">{data.flags.length} student{data.flags.length === 1 ? ' is' : 's are'} not responding to intervention</h2>
          <p className="muted small">Trend below the goal line after 6 or more weekly checks. The app suggests; the MTSS team decides.</p>
          <ul className="flags">
            {data.flags.map((f) => (
              <li key={f.studentId}>
                <button className="link-btn" onClick={() => setOpenStudent(f.studentId)}>{f.name}</button>
                <span className="muted small">{f.groupName}</span>
                <Sparkline points={f.points} goalSlope={f.goalSlope} />
                <span className="small">{f.reason}</span>
                <span className="small flag-next">{f.nextStep}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.suggestedGroups.length > 0 && (
        <SuggestedGroupsPanel key={data.suggestedGroups.map((g) => g.studentIds.join()).join('|')} data={data} teacherId={teacher.id} onSaved={load} onOpen={setOpenStudent} />
      )}

      <GroupsPanel groups={data.groups} names={names} onLogged={load} onOpen={setOpenStudent} />

      <section className="card" aria-labelledby="class-h">
        <div className="card-head">
          <h2 id="class-h">{isMath ? 'Class skill map' : 'Readers by profile'}</h2>
          {!isMath && (
            <div className="segmented" role="tablist">
              <button role="tab" aria-selected={tab === 'students'} className={tab === 'students' ? 'active' : ''} onClick={() => setTab('students')}>Students</button>
              <button role="tab" aria-selected={tab === 'cards'} className={tab === 'cards' ? 'active' : ''} onClick={() => setTab('cards')}>Cards for content teachers</button>
            </div>
          )}
        </div>
        {isMath ? (
          <SkillMap data={data} onOpen={setOpenStudent} />
        ) : tab === 'students' ? (
          <ReadingTable data={data} onOpen={setOpenStudent} />
        ) : (
          <ContentCards data={data} />
        )}
      </section>

      {openStudent && <StudentDrawer studentId={openStudent} onClose={() => setOpenStudent(null)} onChanged={load} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

function cellClass(v: number | undefined) {
  if (v === undefined) return 'cell-none';
  if (v < 50) return 'cell-gap';
  if (v < 75) return 'cell-dev';
  return 'cell-secure';
}

function SkillMap({ data, onOpen }: { data: DashboardData; onOpen: (id: string) => void }) {
  const groupName = new Map(data.groups.map((g) => [g.id, g.name]));
  const needCounts = data.focusDefs.map((f) => data.students.filter((s) => (s.skills?.[f.id] ?? 100) < 50).length);
  return (
    <>
      <p className="muted small">
        Each cell is the student's latest score on that skill (0-100). Darker means a bigger need. Sorted by risk. Select a name for the full profile.
      </p>
      <div className="legend">
        <span className="legend-item"><span className="legend-swatch cell-gap" aria-hidden /> Gap (under 50)</span>
        <span className="legend-item"><span className="legend-swatch cell-dev" aria-hidden /> Developing (50-74)</span>
        <span className="legend-item"><span className="legend-swatch cell-secure" aria-hidden /> Secure (75+)</span>
      </div>
      <div className="table-wrap">
        <table className="skillmap">
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">Risk (fall → now)</th>
              {data.focusDefs.map((f, i) => (
                <th key={f.id} scope="col" className="num" title={f.name}>
                  {f.short}
                  <div className="muted small">{needCounts[i]} with a gap</div>
                </th>
              ))}
              <th scope="col">Group</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.id}>
                <th scope="row">
                  <button className="link-btn" onClick={() => onOpen(s.id)}>{s.name}</button>
                  {s.iep && <span className="tag mini">IEP</span>}
                  {s.ell && <span className="tag mini">EL</span>}
                </th>
                <td><RiskChange from={s.fallRisk} to={s.currentRisk} />{!s.winterDone && <span className="muted small"> (fall)</span>}</td>
                {data.focusDefs.map((f) => {
                  const v = s.skills?.[f.id];
                  return (
                    <td key={f.id} className={`num cell ${cellClass(v)}`} title={`${s.name} · ${f.name}: ${v ?? 'no score'}`}>
                      {v ?? '—'}
                    </td>
                  );
                })}
                <td className="small">{s.groupId ? groupName.get(s.groupId) : s.currentRisk && s.currentRisk !== 'on_track' ? <span className="late">Needs a group</span> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const PROFILE_SHORT: Record<ReaderProfileId, string> = { decoding: 'Decoding', fluency: 'Fluency', vocabulary: 'Vocabulary', comprehension: 'Comprehension', on_track: 'On track' };

function ReadingTable({ data, onOpen }: { data: DashboardData; onOpen: (id: string) => void }) {
  // Secondary teachers see 120-180 students, so start with the students who need attention.
  const [filter, setFilter] = useState<string>(data.students.length > 40 ? 'flagged' : 'all');
  const groupName = new Map(data.groups.map((g) => [g.id, g.name]));
  const counts = data.focusDefs.map((f) => ({ ...f, n: data.students.filter((s) => s.profile === f.id).length }));
  const rows = data.students.filter((s) => filter === 'all' || (filter === 'flagged' ? s.currentRisk !== 'on_track' : s.profile === filter));
  return (
    <>
      <p className="muted small">
        The screener flags students; the component diagnostic explains why. Profiles are written for teachers in plain language.
      </p>
      <div className="chips" role="group" aria-label="Filter by profile">
        <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All ({data.students.length})</button>
        <button className={`chip ${filter === 'flagged' ? 'active' : ''}`} onClick={() => setFilter('flagged')}>Flagged now ({data.students.filter((s) => s.currentRisk !== 'on_track').length})</button>
        {counts.map((c) => (
          <button key={c.id} className={`chip ${filter === c.id ? 'active' : ''}`} onClick={() => setFilter(c.id)}>{c.name} ({c.n})</button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">Period</th>
              <th scope="col">Risk (fall → now)</th>
              <th scope="col" className="num">Comprehension</th>
              <th scope="col" className="num">Reading rate</th>
              <th scope="col">Reader profile</th>
              <th scope="col">Group</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <th scope="row">
                  <button className="link-btn" onClick={() => onOpen(s.id)}>{s.name}</button>
                  {s.iep && <span className="tag mini">IEP</span>}
                  {s.ell && <span className="tag mini">EL</span>}
                </th>
                <td className="small">{s.className.split(' · ')[0]}</td>
                <td><RiskChange from={s.fallRisk} to={s.currentRisk} /></td>
                <td className="num">{s.comprehension ?? '—'}%</td>
                <td className="num">{s.efficiencyWpm ? `${s.efficiencyWpm} wpm` : '—'}</td>
                <td>{s.profile ? <span className={`profile-pill p-${s.profile}`}>{PROFILE_SHORT[s.profile]}</span> : <span className="muted small">—</span>}</td>
                <td className="small">{s.groupId ? groupName.get(s.groupId) : s.currentRisk !== 'on_track' ? <span className="late">Needs a group</span> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

interface ContentCard { studentId: string; name: string; className: string; profile: ReaderProfileId; title: string; helps: string; ell: boolean; iep: boolean }

function ContentCards({ data }: { data: DashboardData }) {
  const [cards, setCards] = useState<ContentCard[] | null>(null);
  useEffect(() => {
    api<{ cards: ContentCard[] }>(`/reading/content-cards/${data.teacher.id}`).then((r) => setCards(r.cards));
  }, [data.teacher.id]);
  const inScope = new Set(data.students.map((s) => s.id));
  const shown = cards?.filter((c) => inScope.has(c.studentId)) ?? [];
  return (
    <>
      <p className="muted small">
        One line per student for science, social studies and math teachers: what helps in their class. Reading levels are never shown to classmates.
      </p>
      <button className="btn small" onClick={() => window.print()}>Print cards</button>
      <div className="cards-grid">
        {shown.map((c) => (
          <div key={c.studentId} className={`content-card p-border-${c.profile}`}>
            <div className="content-card-head">
              <strong>{c.name}</strong>
              <span className="muted small">{c.className.split(' · ')[0]}</span>
            </div>
            <div className="small"><span className={`profile-pill p-${c.profile}`}>{c.title}</span> {c.iep && <span className="tag mini">IEP</span>} {c.ell && <span className="tag mini">EL</span>}</div>
            <p className="small">{c.helps}</p>
          </div>
        ))}
      </div>
    </>
  );
}

function GroupsPanel({ groups, names, onLogged, onOpen }: { groups: InterventionGroup[]; names: Map<string, StudentRow>; onLogged: () => void; onOpen: (id: string) => void }) {
  return (
    <section className="card" id="groups" aria-labelledby="groups-h">
      <h2 id="groups-h">Intervention groups</h2>
      <p className="muted small">Log a session in one tap. Attendance and minutes build the fidelity record MTSS teams need.</p>
      <div className="groups-grid">
        {groups.map((g) => (
          <GroupCard key={g.id} g={g} names={names} onLogged={onLogged} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function GroupCard({ g, names, onLogged, onOpen }: { g: InterventionGroup; names: Map<string, StudentRow>; onLogged: () => void; onOpen: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [present, setPresent] = useState<Set<string>>(new Set(g.studentIds));
  const [saving, setSaving] = useState(false);
  const [justLogged, setJustLogged] = useState(false);
  const held = g.sessions.length;
  const attendance = held ? Math.round((100 * g.sessions.reduce((t, s) => t + s.presentIds.length, 0)) / (held * Math.max(1, g.studentIds.length))) : 0;
  const last = g.sessions[g.sessions.length - 1];

  const log = async (ids: string[]) => {
    setSaving(true);
    await api(`/groups/${g.id}/sessions`, { method: 'POST', json: { presentIds: ids } });
    setSaving(false);
    setEditing(false);
    setJustLogged(true);
    onLogged();
  };

  return (
    <div className="group-card">
      <div className="group-head">
        <strong>{g.name}</strong>
        <span className="muted small">{g.meets}</span>
      </div>
      <div className="small">Focus: {g.focusName}</div>
      <div className="small next-lesson">Next lesson: <strong>{g.lessons[g.nextLessonIndex] ?? '—'}</strong></div>
      <div className="chips">
        {g.studentIds.map((id) => {
          const s = names.get(id);
          return (
            <button key={id} className="chip" onClick={() => onOpen(id)}>
              {s ? s.name : 'Student in another period'}
              {s?.progressStatus === 'not_responding' && <span className="flag-dot" title="Not responding" aria-label="not responding">●</span>}
            </button>
          );
        })}
      </div>
      <div className="muted small">
        {held} sessions held · {attendance}% attendance{last && ` · last ${fmtDate(last.date)}`}
      </div>
      {editing ? (
        <div className="attendance">
          {g.studentIds.map((id) => (
            <label key={id} className="check">
              <input
                type="checkbox"
                checked={present.has(id)}
                onChange={(e) => {
                  const next = new Set(present);
                  if (e.target.checked) next.add(id);
                  else next.delete(id);
                  setPresent(next);
                }}
              />
              {names.get(id)?.name ?? id}
            </label>
          ))}
          <div className="row">
            <button className="btn small primary" disabled={saving} onClick={() => log([...present])}>Save session</button>
            <button className="btn small" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="row">
          <button className="btn small primary" disabled={saving} onClick={() => log(g.studentIds)}>
            {justLogged ? 'Logged ✓ Log another' : 'Log today: all present'}
          </button>
          <button className="btn small" onClick={() => setEditing(true)}>Edit attendance</button>
        </div>
      )}
    </div>
  );
}

function SuggestedGroupsPanel({ data, teacherId, onSaved, onOpen }: { data: DashboardData; teacherId: string; onSaved: () => void; onOpen: (id: string) => void }) {
  const [groups, setGroups] = useState<SuggestedGroup[]>(data.suggestedGroups);
  const [saving, setSaving] = useState(false);
  const names = useMemo(() => new Map(data.students.map((s) => [s.id, s])), [data.students]);

  const move = (sid: string, toIndex: number) => {
    setGroups((gs) => {
      const next = gs.map((g) => ({ ...g, studentIds: g.studentIds.filter((id) => id !== sid) }));
      next[toIndex].studentIds.push(sid);
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    await api(`/teachers/${teacherId}/groups`, { method: 'POST', json: { groups: groups.filter((g) => g.studentIds.length) } });
    setSaving(false);
    onSaved();
  };

  return (
    <section className="card suggested" id="suggested" aria-labelledby="sugg-h">
      <h2 id="sugg-h">Suggested groups for flagged students not yet in a group</h2>
      <p className="muted small">Grouped by shared skill gap. Move students between groups, then save. Nothing changes until you save.</p>
      <div className="groups-grid">
        {groups.map((g, gi) => (
          <div key={gi} className="group-card dashed">
            <div className="group-head">
              <strong>{g.existingGroupId ? `Add to ${g.focusName}` : `New group: ${g.focusName}`}</strong>
              <span className="muted small">{g.studentIds.length} student{g.studentIds.length === 1 ? '' : 's'}</span>
            </div>
            <ul className="plain-list">
              {g.studentIds.map((sid) => {
                const s = names.get(sid);
                return (
                  <li key={sid} className="sugg-row">
                    <button className="link-btn" onClick={() => onOpen(sid)}>{s?.name ?? sid}</button>
                    <RiskBadge risk={s?.currentRisk} compact />
                    {groups.length > 1 && (
                      <select aria-label={`Move ${s?.name} to another group`} value={gi} onChange={(e) => move(sid, Number(e.target.value))}>
                        {groups.map((og, oi) => (
                          <option key={oi} value={oi}>{oi === gi ? 'Move to…' : og.existingGroupId ? og.focusName : `New: ${og.focusName}`}</option>
                        ))}
                      </select>
                    )}
                  </li>
                );
              })}
              {g.studentIds.length === 0 && <li className="muted small">Empty, will be skipped</li>}
            </ul>
          </div>
        ))}
      </div>
      <button className="btn primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save groups'}</button>
    </section>
  );
}
