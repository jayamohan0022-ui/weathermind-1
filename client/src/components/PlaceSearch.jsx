import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api.js';

export const placeLabel = (p) => [p.name, p.admin1, p.country].filter(Boolean).join(', ');

// Accessible combobox (WAI-ARIA 1.2 pattern): arrow keys, Enter, Escape; announces result count.
export default function PlaceSearch({ value, onSelect }) {
  const id = useId();
  const [text, setText] = useState(value ? placeLabel(value) : '');
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState('idle'); // idle | loading | empty | error
  const selectedText = useRef(value ? placeLabel(value) : '');

  // Sync the text box only when a place is selected from outside; never wipe what the user is typing.
  useEffect(() => { if (value) { const t = placeLabel(value); selectedText.current = t; setText(t); } }, [value]);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2 || q === selectedText.current) { setItems([]); setStatus('idle'); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setStatus('loading');
      try {
        const { results } = await api.geocode(q, ctrl.signal);
        setItems(results); setActive(-1); setOpen(true);
        setStatus(results.length ? 'idle' : 'empty');
      } catch (e) { if (e.name !== 'AbortError') setStatus('error'); }
    }, 300);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [text]);

  const choose = (p) => {
    selectedText.current = placeLabel(p); setText(selectedText.current);
    setOpen(false); setItems([]); onSelect(p);
  };
  const onKey = (e) => {
    if (!open || !items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(items[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="field combo">
      <label htmlFor={id}>Place</label>
      <input
        id={id} type="text" autoComplete="off" placeholder="City, town or region…" maxLength={80}
        role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        value={text}
        onChange={(e) => { setText(e.target.value); if (value) onSelect(null); }}
        onKeyDown={onKey} onFocus={() => items.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {open && items.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="combo-list">
          {items.map((p, i) => (
            <li key={`${p.id}-${i}`} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
                className={i === active ? 'active' : ''} onMouseDown={() => choose(p)}>
              <strong>{p.name}</strong><span className="muted"> {[p.admin1, p.country].filter(Boolean).join(', ')}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint" aria-live="polite">
        {status === 'loading' && 'Searching…'}
        {status === 'empty' && 'No places found. Try a different spelling.'}
        {status === 'error' && 'Search is unavailable right now.'}
        {open && items.length > 0 && `${items.length} suggestions. Use arrow keys to choose.`}
      </p>
    </div>
  );
}
