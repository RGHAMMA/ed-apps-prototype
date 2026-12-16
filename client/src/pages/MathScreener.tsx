import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData, MathItemPublic, MathResponse, MathScreenerForm, MathVisual, TeacherSummary } from '../../../shared/types';
import { api, speak, stopSpeaking } from '../api';

const AVATAR_COLORS = ['#257de0', '#00a888', '#e76624', '#6a4ce2', '#d28e05', '#e24d8b', '#0aac23', '#eb6263'];

export default function MathScreener({ teachers, teacher }: { teachers: TeacherSummary[]; teacher: TeacherSummary }) {
  const mathTeachers = teachers.filter((t) => t.subject === 'math');
  const [teacherId, setTeacherId] = useState(teacher.subject === 'math' ? teacher.id : mathTeachers[0].id);
  const [roster, setRoster] = useState<DashboardData | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);

  const loadRoster = useCallback(() => api<DashboardData>(`/dashboard/${teacherId}`).then(setRoster), [teacherId]);
  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  if (studentId) {
    return (
      <ScreenerSession
        studentId={studentId}
        onExit={() => {
          stopSpeaking();
          setStudentId(null);
          loadRoster();
        }}
      />
    );
  }

  const done = roster?.students.filter((s) => s.winterDone).length ?? 0;
  const sorted = roster ? [...roster.students].sort((a, b) => a.firstName.localeCompare(b.firstName)) : [];
  return (
    <div className="screener-launch">
      <div className="page-head">
        <div>
          <h1>K-6 math screener</h1>
          <p className="muted">
            Winter window. About 10-15 minutes. Every item can be read aloud, there are no timers, and students never see a score or a risk label.
          </p>
        </div>
        {teacher.subject !== 'math' && (
          <label className="section-select">
            <span className="field-label">Class</span>
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              {mathTeachers.map((t) => (
                <option key={t.id} value={t.id}>{t.classes[0].name} ({t.name})</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {roster && (
        <section className="card">
          <div className="card-head">
            <h2>{roster.teacher.classes[0].name}: {done} of {roster.students.length} finished</h2>
            <Link className="btn small" to={`/prototype?teacher=${teacherId}`}>See results on the dashboard</Link>
          </div>
          <p className="muted small">Students tap their own name to start. (Picture or QR-code login for K-2 in the full product.)</p>
          <div className="meter big"><span style={{ width: `${(100 * done) / roster.students.length}%` }} /></div>
          <div className="roster">
            {sorted.map((s, i) => (
              <button key={s.id} className={`roster-tile ${s.winterDone ? 'done' : ''}`} onClick={() => setStudentId(s.id)}>
                <span className="avatar" style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }} aria-hidden>
                  {s.firstName[0]}
                </span>
                <span className="roster-name">{s.firstName} {s.name.split(' ').slice(-1)[0][0]}.</span>
                <span className="roster-status">{s.winterDone ? '✓ Done' : 'Not yet'}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ScreenerSession({ studentId, onExit }: { studentId: string; onExit: () => void }) {
  const [form, setForm] = useState<MathScreenerForm | null>(null);
  const [index, setIndex] = useState(-1); // -1 = welcome screen
  const [responses, setResponses] = useState<MathResponse[]>([]);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(Date.now());

  useEffect(() => {
    api<MathScreenerForm>(`/math/screener?studentId=${studentId}`).then(setForm).catch((e) => setError(e.message));
  }, [studentId]);

  const item = form && index >= 0 ? form.items[index] : null;

  useEffect(() => {
    shownAt.current = Date.now();
    if (item && form?.autoReadAloud) speak(item.speak);
  }, [item, form?.autoReadAloud]);

  const answer = async (r: Omit<MathResponse, 'itemId' | 'ms'>) => {
    if (!form || !item) return;
    const next = [...responses.filter((x) => x.itemId !== item.id), { itemId: item.id, ms: Date.now() - shownAt.current, ...r }];
    setResponses(next);
    if (index + 1 < form.items.length) {
      setIndex(index + 1);
    } else {
      stopSpeaking();
      try {
        await api('/math/screener', { method: 'POST', json: { studentId, responses: next } });
        setFinished(true);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  };

  if (error) return <div className="card"><p>{error}</p><button className="btn" onClick={onExit}>Back</button></div>;
  if (!form) return <p className="muted">Getting ready…</p>;

  if (finished) {
    return (
      <div className="student-stage">
        <div className="student-card center">
          <div className="celebrate" aria-hidden>★</div>
          <h1>You did it, {form.student.firstName}!</h1>
          <p className="big-text">Thank you for showing what you know.</p>
          <button className="btn primary big" onClick={onExit}>Back to the class list</button>
        </div>
      </div>
    );
  }

  if (index === -1) {
    const intro = `Hi ${form.student.firstName}! Let's do some math. Some questions might feel easy and some might feel tricky. That's okay. Just do your best. Tap the speaker any time to hear a question.`;
    return (
      <div className="student-stage">
        <div className="student-card center">
          <h1>Hi, {form.student.firstName}!</h1>
          <p className="big-text">Let's do some math. Some questions might feel easy and some might feel tricky. That's okay. Just do your best.</p>
          <div className="row center">
            <button className="btn big" onClick={() => speak(intro)}><span aria-hidden>🔊</span> Hear this</button>
            <button className="btn primary big" onClick={() => setIndex(0)}>Start</button>
          </div>
          <p className="muted small">{form.bandLabel} form · {form.items.length} questions · No timer</p>
        </div>
      </div>
    );
  }

  return (
    <div className="student-stage">
      <div className="student-top">
        <button className="btn small" onClick={onExit}>Pause and exit</button>
        <div className="dots-progress" role="progressbar" aria-valuemin={1} aria-valuemax={form.items.length} aria-valuenow={index + 1} aria-label={`Question ${index + 1} of ${form.items.length}`}>
          {form.items.map((it, i) => (
            <span key={it.id} className={i < index ? 'done' : i === index ? 'current' : ''} />
          ))}
        </div>
        <span />
      </div>
      {item && <ItemView key={item.id} item={item} onAnswer={answer} />}
    </div>
  );
}

function ItemView({ item, onAnswer }: { item: MathItemPublic; onAnswer: (r: { choice?: number; value?: number }) => void }) {
  return (
    <div className="student-card">
      <div className="prompt-row">
        <h1 className="prompt">{item.prompt}</h1>
        <button className="speak-btn" onClick={() => speak(item.speak)} aria-label="Read the question aloud">
          <span aria-hidden>🔊</span>
        </button>
      </div>
      {item.visual && <Visual v={item.visual} />}
      {item.type === 'choice' && item.options && (
        <div className={`options ${item.options.length > 3 ? 'four' : ''}`}>
          {item.options.map((o, i) => (
            <button key={i} className="option" onClick={() => onAnswer({ choice: i })}>{o}</button>
          ))}
        </div>
      )}
      {item.type === 'numberline' && item.numberline && <NumberLine nl={item.numberline} onDone={(value) => onAnswer({ value })} />}
    </div>
  );
}

function Visual({ v }: { v: MathVisual }) {
  if (v.kind === 'dots') {
    const perRow = 5;
    const rows = Math.ceil(v.count / perRow);
    return (
      <svg className="visual" viewBox={`0 0 ${perRow * 56 + 8} ${rows * 56 + 8}`} role="img" aria-label={`${v.count} dots`} style={{ maxWidth: 320 }}>
        {Array.from({ length: v.count }, (_, i) => (
          <circle key={i} cx={32 + (i % perRow) * 56} cy={32 + Math.floor(i / perRow) * 56} r={20} fill="#257de0" />
        ))}
      </svg>
    );
  }
  if (v.kind === 'tens') {
    const w = v.tens * 34 + 30 + Math.ceil(v.ones / 5) * 30;
    return (
      <svg className="visual" viewBox={`0 0 ${w} 230`} role="img" aria-label={`${v.tens} tens rods and ${v.ones} ones cubes`} style={{ maxWidth: 360 }}>
        {Array.from({ length: v.tens }, (_, i) => (
          <g key={i}>
            {Array.from({ length: 10 }, (_, j) => (
              <rect key={j} x={6 + i * 34} y={6 + j * 21} width={24} height={19} rx={2} fill="#338ced" stroke="#1b64be" />
            ))}
          </g>
        ))}
        {Array.from({ length: v.ones }, (_, i) => (
          <rect key={i} x={v.tens * 34 + 30 + Math.floor(i / 5) * 30} y={6 + (i % 5) * 26} width={22} height={22} rx={2} fill="#f2a600" stroke="#b07800" />
        ))}
      </svg>
    );
  }
  if (v.kind === 'fraction') {
    const W = 400;
    const part = W / v.denominator;
    return (
      <svg className="visual" viewBox={`0 0 ${W + 8} 76`} role="img" aria-label={`A bar split into ${v.denominator} equal parts with ${v.numerator} shaded`} style={{ maxWidth: 420 }}>
        {Array.from({ length: v.denominator }, (_, i) => (
          <rect key={i} x={4 + i * part} y={4} width={part} height={68} fill={i < v.numerator ? '#00a888' : '#ffffff'} stroke="#191919" strokeWidth={2} />
        ))}
      </svg>
    );
  }
  return null;
}

function NumberLine({ nl, onDone }: { nl: { min: number; max: number; labels: string[] }; onDone: (value: number) => void }) {
  const [value, setValue] = useState<number | null>(null);
  const W = 640;
  const pad = 40;
  const x = (v: number) => pad + ((v - nl.min) / (nl.max - nl.min)) * (W - 2 * pad);
  const place = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const frac = Math.min(1, Math.max(0, (px - pad) / (W - 2 * pad)));
    setValue(nl.min + frac * (nl.max - nl.min));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = (nl.max - nl.min) / 50;
    if (e.key === 'ArrowRight') setValue((v) => Math.min(nl.max, (v ?? (nl.min + nl.max) / 2) + step));
    if (e.key === 'ArrowLeft') setValue((v) => Math.max(nl.min, (v ?? (nl.min + nl.max) / 2) - step));
  };
  return (
    <div className="numberline">
      <svg
        viewBox={`0 0 ${W} 120`}
        onClick={place}
        onKeyDown={onKey}
        tabIndex={0}
        role="slider"
        aria-valuemin={nl.min}
        aria-valuemax={nl.max}
        aria-valuenow={value ?? undefined}
        aria-label="Number line. Tap or use the arrow keys to place your answer."
      >
        <rect x={0} y={0} width={W} height={120} fill="transparent" />
        <line x1={pad} x2={W - pad} y1={60} y2={60} stroke="#191919" strokeWidth={4} strokeLinecap="round" />
        {nl.labels.map((l, i) => {
          const lx = pad + (i / (nl.labels.length - 1)) * (W - 2 * pad);
          return (
            <g key={l}>
              <line x1={lx} x2={lx} y1={44} y2={76} stroke="#191919" strokeWidth={4} />
              <text x={lx} y={106} textAnchor="middle" fontSize={26} fontWeight={600}>{l}</text>
            </g>
          );
        })}
        {value !== null && (
          <g>
            <line x1={x(value)} x2={x(value)} y1={22} y2={60} stroke="#e76624" strokeWidth={4} />
            <circle cx={x(value)} cy={20} r={12} fill="#e76624" />
          </g>
        )}
      </svg>
      <button className="btn primary big" disabled={value === null} onClick={() => value !== null && onDone(value)}>
        {value === null ? 'Tap the line' : "That's my answer"}
      </button>
    </div>
  );
}
