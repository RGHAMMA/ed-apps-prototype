import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { v1 } from './api';

type Hit = { id: string; name: string; grade: string; school: string };

/** Search students in your scope by name or ID. Enter opens the first match. */
export default function StudentSearch({ onPick, placeholder = 'Find a student' }: { onPick?: (h: Hit) => void; placeholder?: string }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (q.trim().length < 2) return setHits([]);
    timer.current = window.setTimeout(() => v1<Hit[]>(`/students?q=${encodeURIComponent(q)}`).then(setHits, () => setHits([])), 200);
  }, [q]);
  const pick = (h: Hit) => {
    setQ('');
    setOpen(false);
    if (onPick) onPick(h);
    else navigate(`/students/${h.id}`);
  };
  return (
    <div className="search" onBlur={() => window.setTimeout(() => setOpen(false), 150)}>
      <label className="sr-only" htmlFor={`search-${placeholder}`}>{placeholder}</label>
      <input
        id={`search-${placeholder}`}
        type="search"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => e.key === 'Enter' && hits[0] && pick(hits[0])}
        autoComplete="off"
      />
      {open && hits.length > 0 && (
        <ul className="search-results" role="listbox">
          {hits.map((h) => (
            <li key={h.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h)}>
                <strong>{h.name}</strong> <span className="muted small">Grade {h.grade} · {h.school}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
