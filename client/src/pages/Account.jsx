import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ICONS } from '../components/ResultView.jsx';

const KEY = { 'Mostly sunny': 'sunny', 'Partly cloudy': 'partly', Cloudy: 'cloudy', Fog: 'fog', 'Showers likely': 'showers', Rainy: 'rain', Thunderstorms: 'storm', Snow: 'snow', Windy: 'windy', 'Very hot': 'hot', Freezing: 'freezing' };
const MODE_LABEL = { forecast: 'Forecast', historical: 'Historical', climate: 'Outlook' };

export default function Account() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [places, setPlaces] = useState(null);
  const [hist, setHist] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.places(), api.history()])
      .then(([p, h]) => { setPlaces(p.places); setHist(h.history); })
      .catch(setError);
  }, []);

  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
  const open = (p, date) => nav('/', { state: { place: { id: p.id, name: p.name, country: p.country, lat: p.lat, lon: p.lon }, date: date ?? tomorrow() } });
  const removePlace = async (id) => { await api.deletePlace(id).catch(setError); setPlaces((l) => l.filter((x) => x.id !== id)); };
  const removeHist = async (id) => { await api.deleteHistory(id).catch(setError); setHist((l) => l.filter((x) => x.id !== id)); };

  return (
    <div className="page">
      <h1>My weather</h1>
      <p className="muted">Signed in as {user.email}</p>
      {error && <div className="alert" role="alert">{error.message}</div>}

      <section className="panel" aria-labelledby="sp">
        <h2 id="sp">Saved places</h2>
        {places === null ? <p className="muted">Loading…</p> : places.length === 0 ? (
          <p className="muted">No saved places yet. Run a prediction and choose “Save place”.</p>
        ) : (
          <ul className="list">
            {places.map((p) => (
              <li key={p.id}>
                <div><strong>{p.name}</strong><span className="muted"> {p.country ?? ''}</span></div>
                <div className="row-actions">
                  <button className="btn ghost small-btn" onClick={() => open(p)}>Tomorrow</button>
                  <button className="link danger" onClick={() => removePlace(p.id)} aria-label={`Remove ${p.name}`}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="hh">
        <h2 id="hh">Recent predictions</h2>
        {hist === null ? <p className="muted">Loading…</p> : hist.length === 0 ? (
          <p className="muted">Your signed-in predictions will appear here.</p>
        ) : (
          <ul className="list">
            {hist.map((h) => (
              <li key={h.id}>
                <div>
                  <span aria-hidden="true">{ICONS[KEY[h.condition]] ?? '🌤️'} </span>
                  <strong>{h.name}</strong> · {h.date} <span className="tag">{MODE_LABEL[h.mode]}</span>
                  <div className="muted small">{h.condition} · {h.tempMax}° / {h.tempMin}°C</div>
                </div>
                <div className="row-actions">
                  <button className="btn ghost small-btn" onClick={() => open(h, h.date)}>Re-run</button>
                  <button className="link danger" onClick={() => removeHist(h.id)} aria-label={`Delete ${h.name} ${h.date}`}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
