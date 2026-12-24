import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import PlaceSearch from '../components/PlaceSearch.jsx';
import ResultView from '../components/ResultView.jsx';

const MIN = '1950-01-01', MAX = '2050-12-31';
const inOneYear = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };
const QUICK = [['Tomorrow', 1], ['Next month', 30], ['1 year', 365], ['5 years', 1825], ['10 years', 3650]];
// Keep only characters the API accepts (mirrors server-side validation).
const clean = (v) => (v ? v.replace(/[^\p{L}\p{N}\s.,'’()\-/]/gu, '').trim().slice(0, 100) || undefined : undefined);
const plus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };

export default function Predict() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { state: routeState } = useLocation();
  const [place, setPlace] = useState(routeState?.place ?? null);
  const [date, setDate] = useState(routeState?.date ?? inOneYear());
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const resultRef = useRef(null);

  const run = async (p = place, d = date) => {
    if (!p) { setError({ message: 'Choose a place from the suggestions first.' }); setStatus('error'); return; }
    if (!d || d < MIN || d > MAX) { setError({ message: `Pick a date between ${MIN} and ${MAX}.` }); setStatus('error'); return; }
    setStatus('loading'); setError(null); setSaved(false); setNotice('');
    try {
      const r = await api.predict({ lat: p.lat, lon: p.lon, name: clean(p.name), country: clean(p.country), date: d });
      setResult(r); setStatus('done');
    } catch (e) {
      setError(e); setStatus('error');
    }
  };

  // Arriving from "My places" with a place/date: run immediately, then clear router state.
  useEffect(() => {
    if (routeState?.place) { run(routeState.place, routeState.date ?? date); nav('.', { replace: true, state: null }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (status === 'done') resultRef.current?.focus(); }, [status, result]);

  const locate = () => {
    if (!navigator.geolocation) { setNotice('Geolocation is not supported by this browser.'); return; }
    setNotice('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = Number(coords.latitude.toFixed(2)), lon = Number(coords.longitude.toFixed(2));
        setPlace({ id: 'geo', name: 'My location', admin1: `${lat}, ${lon}`, country: null, lat, lon });
        setNotice('Using your current location.');
      },
      () => setNotice('Location permission denied. Search for a place instead.'),
      { timeout: 8000, maximumAge: 600000 },
    );
  };

  const save = async () => {
    try { await api.savePlace({ name: clean(result.place.name) ?? 'Saved place', country: clean(result.place.country), lat: result.place.lat, lon: result.place.lon }); setSaved(true); }
    catch (e) { setNotice(e.message); }
  };

  return (
    <div className="page">
      <section className="intro">
        <h1>What will the weather be like?</h1>
        <p className="lead">Any place on Earth, any date from 1950 to 2050. Near-term dates use live forecast models; far-future dates use climate-model outlooks compared with the recent past.</p>
      </section>

      <form className="panel" onSubmit={(e) => { e.preventDefault(); run(); }} noValidate>
        <div className="grid2">
          <PlaceSearch value={place} onSelect={setPlace} />
          <div className="field">
            <label htmlFor="date">Date</label>
            <input id="date" type="date" min={MIN} max={MAX} value={date} onChange={(e) => setDate(e.target.value)} required />
            <div className="chips" role="group" aria-label="Quick dates">
              {QUICK.map(([l, d]) => (<button type="button" key={l} className="chip" onClick={() => setDate(plus(d))}>{l}</button>))}
            </div>
          </div>
        </div>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={locate}>📍 Use my location</button>
          <button type="submit" className="btn" disabled={status === 'loading'}>{status === 'loading' ? 'Analysing…' : 'Get outlook'}</button>
        </div>
        <p className="hint" role="status" aria-live="polite">{notice}</p>
      </form>

      <div aria-live="polite">
        {status === 'loading' && (
          <div className="skeleton" role="status" aria-label="Loading results"><div /><div /><div /></div>
        )}
        {status === 'error' && error && (
          <div className="alert" role="alert">
            <strong>Couldn’t get a result.</strong> {error.message}
            {error.details?.map((d) => <div key={d.field} className="small">• {d.field}: {d.message}</div>)}
            {error.requestId && <div className="small muted">Reference: {error.requestId}</div>}
            {error.status !== 400 && <div><button className="btn ghost small-btn" onClick={() => run()}>Try again</button></div>}
          </div>
        )}
      </div>

      {status === 'done' && result && (
        <div ref={resultRef} tabIndex={-1} style={{ outline: 'none' }}>
          <ResultView result={result} canSave={Boolean(user)} saved={saved} onSave={save} />
          {!user && <p className="muted center small">Sign in to save places and keep your prediction history.</p>}
        </div>
      )}
    </div>
  );
}
