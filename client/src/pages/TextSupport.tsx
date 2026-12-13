import { useState } from 'react';
import type { TextSupportResult } from '../../../shared/types';
import { api } from '../api';

// An original sample text, written for this prototype, like one a science teacher might upload.
const SAMPLE = `Volcanoes form where melted rock, called magma, rises from deep inside the Earth. Most volcanoes are found along the edges of tectonic plates, the giant slabs of rock that make up the planet's outer layer. When two plates pull apart or one plate slides beneath another, magma can push its way up through cracks in the crust.

Not every eruption looks the same. In Hawaii, the magma is runny and contains little gas, so lava flows out slowly in glowing rivers. Scientists call this an effusive eruption. In other places, the magma is thick and sticky, which traps gas inside. Pressure builds until the volcano explodes, throwing ash and rock high into the atmosphere. These explosive eruptions can affect weather far away, because tiny ash particles block some sunlight.

Volcanologists, the scientists who study volcanoes, watch for warning signs before an eruption. They measure small earthquakes, changes in the shape of the ground, and the gases escaping from vents. This monitoring gives communities time to prepare and evacuate. Although eruptions can be destructive, volcanic soil is also very fertile, which is one reason people have farmed near volcanoes for thousands of years.`;

type Review = 'pending' | 'approved' | 'removed';

export default function TextSupport() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<TextSupportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState('');
  const [vocabOn, setVocabOn] = useState<Record<string, boolean>>({});
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const [published, setPublished] = useState(false);

  const analyze = async () => {
    setError(null);
    setLoading(true);
    setPublished(false);
    try {
      const r = await api<TextSupportResult>('/reading/text-support', { method: 'POST', json: { text } });
      setResult(r);
      setSummary(r.shortSummary);
      setVocabOn(Object.fromEntries(r.vocabulary.map((v) => [v.word, true])));
      setReviews(Object.fromEntries(r.questions.map((q) => [q.id, 'pending'])));
    } catch (e) {
      setError((e as Error).message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const pending = Object.values(reviews).filter((r) => r === 'pending').length;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Text support for content classes</h1>
          <p className="muted">
            Paste a class reading. Get key vocabulary, a short summary and quick comprehension checks. You review everything before students see it.
          </p>
        </div>
      </div>
      <div className="notice">
        <strong>Prototype note:</strong> this version uses simple text rules (word length, frequency and sentence position). The product would use AI for these drafts, labeled in the app, and still nothing reaches students without teacher approval.
      </div>

      <section className="card">
        <label className="field-label" htmlFor="ts-text">Class reading</label>
        <textarea id="ts-text" className="ts-input" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a reading from your class (at least 40 words)…" />
        <div className="row">
          <button className="btn primary" onClick={analyze} disabled={loading || !text.trim()}>{loading ? 'Working…' : 'Make supports'}</button>
          <button className="btn" onClick={() => setText(SAMPLE)}>Use a sample science text</button>
        </div>
        {error && <p className="late">{error}</p>}
      </section>

      {result && (
        <>
          <section className="card">
            <h2>About grade {Math.round(result.gradeLevel)} reading level</h2>
            <p className="muted small">
              Flesch-Kincaid estimate from sentence length and syllables per word. {result.wordCount} words, {result.sentenceCount} sentences, {result.avgSentenceLength} words per sentence on average.
            </p>
            {result.longSentences.length > 0 && (
              <>
                <div className="field-label">Long sentences you might split for struggling readers</div>
                <ul className="plain-list small">
                  {result.longSentences.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </>
            )}
          </section>

          <div className="grid-2">
            <section className="card">
              <h2>Key vocabulary</h2>
              <p className="muted small">Pre-teach these before reading. Uncheck any you don't need.</p>
              <table className="data-table">
                <thead><tr><th>Use</th><th>Word</th><th>Word parts</th><th className="num">Times used</th></tr></thead>
                <tbody>
                  {result.vocabulary.map((v) => (
                    <tr key={v.word}>
                      <td><input type="checkbox" aria-label={`Include ${v.word}`} checked={vocabOn[v.word] ?? false} onChange={(e) => setVocabOn((o) => ({ ...o, [v.word]: e.target.checked }))} /></td>
                      <td><strong>{v.word}</strong></td>
                      <td className="small">{v.parts ?? <span className="muted">—</span>}</td>
                      <td className="num">{v.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="card">
              <h2>Short summary</h2>
              <p className="muted small">Built from the most central sentences. Edit it into a simpler version for students who need one.</p>
              <textarea className="ts-input" rows={6} value={summary} onChange={(e) => setSummary(e.target.value)} aria-label="Short summary" />
            </section>
          </div>

          <section className="card">
            <h2>Comprehension checks: {pending ? `${pending} to review` : 'all reviewed'}</h2>
            <p className="muted small">Fill-in-the-blank questions from key sentences. Approve or remove each one.</p>
            <ol className="checks">
              {result.questions.map((q) => (
                <li key={q.id} className={`check-q ${reviews[q.id]}`}>
                  <p>{q.prompt}</p>
                  <div className="chips">
                    {q.options.map((o) => (
                      <span key={o} className={`chip static ${o === q.answer ? 'answer' : ''}`}>{o}{o === q.answer && ' ✓'}</span>
                    ))}
                  </div>
                  <div className="row">
                    <button className="btn small primary" onClick={() => setReviews((r) => ({ ...r, [q.id]: 'approved' }))} aria-pressed={reviews[q.id] === 'approved'}>
                      {reviews[q.id] === 'approved' ? 'Approved ✓' : 'Approve'}
                    </button>
                    <button className="btn small" onClick={() => setReviews((r) => ({ ...r, [q.id]: 'removed' }))} aria-pressed={reviews[q.id] === 'removed'}>
                      {reviews[q.id] === 'removed' ? 'Removed' : 'Remove'}
                    </button>
                  </div>
                </li>
              ))}
              {result.questions.length === 0 && <li className="muted">No questions could be built from this text. Try a longer reading.</li>}
            </ol>
          </section>

          <section className="card row spread">
            <div>
              <strong>Share with students</strong>
              <div className="muted small">
                {Object.values(vocabOn).filter(Boolean).length} words, the summary and {Object.values(reviews).filter((r) => r === 'approved').length} questions.
              </div>
            </div>
            <button className="btn primary" disabled={pending > 0 || published} onClick={() => setPublished(true)}>
              {published ? 'Ready for students ✓' : pending > 0 ? 'Review all questions first' : 'Approve and share'}
            </button>
          </section>
          {published && <p className="muted small">Prototype: materials are marked approved but not sent anywhere.</p>}
        </>
      )}
    </div>
  );
}
