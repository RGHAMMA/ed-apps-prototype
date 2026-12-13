import { useEffect, useState } from 'react';
import type { FamilyLetter } from '../../../shared/types';
import { api } from '../api';

export function FamilyLetterModal({ studentId, onClose, onSent }: { studentId: string; onClose: () => void; onSent: () => void }) {
  const [lang, setLang] = useState<'en' | 'es'>('en');
  const [letter, setLetter] = useState<FamilyLetter | null>(null);
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    api<FamilyLetter>(`/students/${studentId}/family-letter?lang=${lang}`).then((l) => {
      setLetter(l);
      setBody(l.body);
    });
  }, [studentId, lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const markSent = async () => {
    await api(`/students/${studentId}/family-letter/sent`, { method: 'POST' });
    setSent(true);
    onSent();
  };

  const print = () => {
    const w = window.open('', '_blank', 'width=700,height=800');
    if (!w) return;
    const doc = w.document;
    doc.title = letter?.subject ?? 'Family letter';
    const pre = doc.createElement('pre');
    pre.style.cssText = 'font: 15px/1.6 Georgia, serif; white-space: pre-wrap; max-width: 600px; margin: 48px auto;';
    pre.textContent = body;
    doc.body.appendChild(pre);
    w.print();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="letter-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="letter-title">Family progress letter</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </div>
        <p className="muted small">
          Drafted from this student's data in plain language. Review and edit before it goes out; nothing is sent automatically.
        </p>
        <div className="segmented" role="group" aria-label="Language">
          <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
          <button className={lang === 'es' ? 'active' : ''} onClick={() => setLang('es')}>Español</button>
        </div>
        {letter ? (
          <>
            <label className="field-label" htmlFor="letter-body">{letter.subject}</label>
            <textarea id="letter-body" className="letter" value={body} onChange={(e) => setBody(e.target.value)} rows={16} />
            <div className="modal-actions">
              <button className="btn" onClick={print}>Print</button>
              <button className="btn primary" onClick={markSent} disabled={sent}>
                {sent ? 'Marked as sent ✓' : 'Mark as sent'}
              </button>
            </div>
            <p className="muted small">In the product this would go through the district's family messaging tool.</p>
          </>
        ) : (
          <p className="muted">Drafting…</p>
        )}
      </div>
    </div>
  );
}
