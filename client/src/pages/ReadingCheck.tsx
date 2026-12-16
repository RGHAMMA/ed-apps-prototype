import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData, GlossaryEntry, PassagePublic, PassageSummary, QuestionType, ReadingAttemptResult, TeacherSummary } from '../../../shared/types';
import { api, speak, stopSpeaking } from '../api';

const TYPE_LABEL: Record<QuestionType, string> = { literal: 'Details', inference: 'Inference', vocabulary: 'Vocabulary', structure: 'Text structure' };

export default function ReadingCheck({ teachers }: { teachers: TeacherSummary[] }) {
  const readingTeacher = teachers.find((t) => t.subject === 'reading')!;
  const [section, setSection] = useState(readingTeacher.classes[0].id);
  const [roster, setRoster] = useState<DashboardData | null>(null);
  const [student, setStudent] = useState<{ id: string; firstName: string } | null>(null);

  const loadRoster = () => api<DashboardData>(`/dashboard/${readingTeacher.id}?section=${section}`).then(setRoster);
  useEffect(() => {
    loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  if (student) {
    return (
      <ReadingSession
        student={student}
        onExit={() => {
          stopSpeaking();
          setStudent(null);
          loadRoster();
        }}
      />
    );
  }

  const done = roster?.students.filter((s) => s.winterDone).length ?? 0;
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>6-12 reading check</h1>
          <p className="muted">
            About 10 minutes, silent, whole class. Students pick a topic, read, and answer questions. It measures comprehension and silent reading rate.
          </p>
        </div>
        <label className="section-select">
          <span className="field-label">Class</span>
          <select value={section} onChange={(e) => setSection(e.target.value)}>
            {readingTeacher.classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
      </div>
      {roster && (
        <section className="card">
          <div className="card-head">
            <h2>{roster.teacher.classes.find((c) => c.id === section)?.name}: {done} of {roster.students.length} have a winter result</h2>
            <Link className="btn small" to={`/prototype?teacher=${readingTeacher.id}&section=${section}`}>See results on the dashboard</Link>
          </div>
          <p className="muted small">A student's first check in the winter window counts as their winter screening. Later checks are practice.</p>
          <div className="roster">
            {[...roster.students].sort((a, b) => a.firstName.localeCompare(b.firstName)).map((s) => (
              <button key={s.id} className={`roster-tile teen ${s.winterDone ? 'done' : ''}`} onClick={() => setStudent({ id: s.id, firstName: s.firstName })}>
                <span className="roster-name">{s.name}</span>
                <span className="roster-status">{s.winterDone ? '✓ Done' : 'Not yet'}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ReadingSession({ student, onExit }: { student: { id: string; firstName: string }; onExit: () => void }) {
  const [passages, setPassages] = useState<PassageSummary[] | null>(null);
  const [passage, setPassage] = useState<PassagePublic | null>(null);
  const [stage, setStage] = useState<'pick' | 'read' | 'questions' | 'result'>('pick');
  const [fontSize, setFontSize] = useState(19);
  const [spacious, setSpacious] = useState(false);
  const [readAloudUsed, setReadAloudUsed] = useState(false);
  const [lookedUp, setLookedUp] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<ReadingAttemptResult | null>(null);
  const [showTeacher, setShowTeacher] = useState(false);
  const startedAt = useRef(0);
  const readSeconds = useRef(0);

  useEffect(() => {
    api<PassageSummary[]>('/reading/passages').then(setPassages);
  }, []);

  const choose = async (id: string) => {
    const p = await api<PassagePublic>(`/reading/passages/${id}`);
    setPassage(p);
    setAnswers({});
    setLookedUp([]);
    setReadAloudUsed(false);
    setResult(null);
    setStage('read');
    startedAt.current = Date.now();
  };

  const doneReading = () => {
    readSeconds.current = (Date.now() - startedAt.current) / 1000;
    stopSpeaking();
    setStage('questions');
  };

  const submit = async () => {
    if (!passage) return;
    const r = await api<ReadingAttemptResult>('/reading/attempts', {
      method: 'POST',
      json: {
        studentId: student.id,
        passageId: passage.id,
        readingSeconds: readSeconds.current,
        readAloudUsed,
        wordsLookedUp: lookedUp,
        answers: Object.entries(answers).map(([questionId, choice]) => ({ questionId, choice })),
      },
    });
    setResult(r);
    setStage('result');
  };

  const textStyle = { fontSize, lineHeight: spacious ? 2.1 : 1.65 };
  const controls = passage && (
    <div className="reader-controls" role="toolbar" aria-label="Reading supports">
      <button className="btn small" onClick={() => setFontSize((f) => Math.max(15, f - 2))} aria-label="Smaller text">A−</button>
      <button className="btn small" onClick={() => setFontSize((f) => Math.min(28, f + 2))} aria-label="Larger text">A+</button>
      <button className={`btn small ${spacious ? 'active' : ''}`} onClick={() => setSpacious((s) => !s)} aria-pressed={spacious}>Line spacing</button>
      <button
        className="btn small"
        onClick={() => {
          setReadAloudUsed(true);
          speak(`${passage.title}. ${passage.paragraphs.join(' ')}`);
        }}
      >
        <span aria-hidden>🔊</span> Read aloud
      </button>
      <button className="btn small" onClick={stopSpeaking}>Stop</button>
    </div>
  );

  if (stage === 'pick') {
    return (
      <div className="student-stage">
        <div className="student-top">
          <button className="btn small" onClick={onExit}>Exit</button>
          <span />
          <span />
        </div>
        <div className="student-card teen">
          <h1>Hi {student.firstName}. Pick something to read.</h1>
          <p className="muted">Read it the way you normally would, then answer six questions. You can look back at the text while you answer.</p>
          <div className="passage-picks">
            {passages?.map((p) => (
              <button key={p.id} className="passage-pick" onClick={() => choose(p.id)}>
                <span className="eyebrow">{p.topic}</span>
                <strong>{p.title}</strong>
                <span className="small">{p.blurb}</span>
                <span className="muted small">{p.wordCount} words · about {Math.max(2, Math.round(p.wordCount / 150))} min</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!passage) return null;

  if (stage === 'read') {
    return (
      <div className="student-stage">
        <div className="student-top">
          <button className="btn small" onClick={onExit}>Exit</button>
          {controls}
          <span />
        </div>
        <article className="student-card teen reader" style={textStyle}>
          <div className="eyebrow">{passage.topic}</div>
          <h1 className="passage-title">{passage.title}</h1>
          <PassageText passage={passage} onLookup={(w) => setLookedUp((l) => (l.includes(w) ? l : [...l, w]))} />
          <p className="muted small hint">Tip: tap an underlined word to see what it means.</p>
          <button className="btn primary big" onClick={doneReading}>I'm done reading</button>
        </article>
      </div>
    );
  }

  if (stage === 'questions') {
    const allAnswered = passage.questions.every((q) => answers[q.id] !== undefined);
    return (
      <div className="student-stage wide">
        <div className="student-top">
          <button className="btn small" onClick={onExit}>Exit</button>
          {controls}
          <span />
        </div>
        <div className="split">
          <article className="student-card teen reader lookback" style={textStyle}>
            <h2 className="passage-title">{passage.title}</h2>
            <PassageText passage={passage} onLookup={(w) => setLookedUp((l) => (l.includes(w) ? l : [...l, w]))} />
          </article>
          <div className="student-card teen questions">
            {passage.questions.map((q, qi) => (
              <fieldset key={q.id} className="question">
                <legend>
                  <span className="q-num">{qi + 1}</span> {q.prompt}
                </legend>
                {q.options.map((o, oi) => (
                  <label key={oi} className={`answer ${answers[q.id] === oi ? 'selected' : ''}`}>
                    <input type="radio" name={q.id} checked={answers[q.id] === oi} onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))} />
                    {o}
                  </label>
                ))}
              </fieldset>
            ))}
            <button className="btn primary big" disabled={!allAnswered} onClick={submit}>
              {allAnswered ? 'Submit answers' : `Answer all ${passage.questions.length} questions to submit`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="student-stage">
      <div className="student-card teen">
        <h1>Nice work, {student.firstName}.</h1>
        <p className="big-text">{result?.studentMessage}</p>
        <h2>Look back at your answers</h2>
        <ul className="review">
          {result?.review.map((r) => (
            <li key={r.questionId} className={r.correct ? 'right' : 'wrong'}>
              <span className="review-icon" aria-hidden>{r.correct ? '✓' : '↺'}</span>
              <div>
                <div><strong>{r.prompt}</strong></div>
                {!r.correct && <div className="small">Answer: {r.answer}</div>}
                <div className="small muted">{r.explanation}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="row">
          <button className="btn" onClick={() => setStage('pick')}>Read another</button>
          <button className="btn primary" onClick={onExit}>Done</button>
        </div>

        <div className="teacher-view">
          <button className="link-btn" onClick={() => setShowTeacher((s) => !s)} aria-expanded={showTeacher}>
            {showTeacher ? 'Hide' : 'Show'} teacher view (not shown to students)
          </button>
          {showTeacher && result && (
            <div className="teacher-box">
              <div className="kv">
                <span>Comprehension</span><span>{result.comprehension}%</span>
                <span>Silent reading rate</span>
                <span>
                  {result.wpm === null ? 'Not scored (read-aloud used)' : result.wpm > 400 ? 'Not scored (read too fast to count)' : `${result.wpm} words per minute`}
                </span>
                {(Object.keys(result.byType) as QuestionType[]).map((t) => (
                  <Fragment key={t}>
                    <span>{TYPE_LABEL[t]}</span>
                    <span>{result.byType[t].correct} of {result.byType[t].total}</span>
                  </Fragment>
                ))}
              </div>
              <p className="small teacher-note">{result.teacherNote}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PassageText({ passage, onLookup }: { passage: PassagePublic; onLookup: (word: string) => void }) {
  const [open, setOpen] = useState<GlossaryEntry | null>(null);
  const regex = useMemo(() => {
    const words = [...passage.glossary].map((g) => g.word).sort((a, b) => b.length - a.length);
    return new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');
  }, [passage]);
  const lookup = (w: string) => passage.glossary.find((g) => g.word.toLowerCase() === w.toLowerCase())!;
  const seen = new Set<string>();

  return (
    <div className="passage-text">
      {passage.paragraphs.map((p, pi) => (
        <p key={pi}>
          {p.split(regex).map((part, i) => {
            if (i % 2 === 0) return part;
            const key = part.toLowerCase();
            // Only underline the first use of each word, to keep the page calm.
            if (seen.has(key)) return part;
            seen.add(key);
            const entry = lookup(part);
            return (
              <button
                key={i}
                className="gloss-word"
                onClick={() => {
                  setOpen(entry);
                  onLookup(entry.word);
                }}
              >
                {part}
              </button>
            );
          })}
        </p>
      ))}
      {open && (
        <div className="gloss-pop" role="dialog" aria-label={`Meaning of ${open.word}`}>
          <div className="row spread">
            <strong>{open.word}</strong>
            <span className="row">
              <button className="icon-btn" onClick={() => speak(`${open.word}. ${open.definition}`)} aria-label="Hear the word and meaning">🔊</button>
              <button className="icon-btn" onClick={() => setOpen(null)} aria-label="Close">×</button>
            </span>
          </div>
          <p>{open.definition}</p>
          {open.parts && <p className="small muted">Word parts: {open.parts}</p>}
        </div>
      )}
    </div>
  );
}
