import { ResponsiveContainer, ComposedChart, BarChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';

export const ICONS = { sunny: '☀️', partly: '⛅', cloudy: '☁️', fog: '🌫️', showers: '🌦️', rain: '🌧️', storm: '⛈️', snow: '❄️', windy: '💨', hot: '🔥', freezing: '🥶' };
const MODE = {
  forecast: { label: 'Forecast', cls: 'b-forecast' },
  historical: { label: 'Historical record', cls: 'b-hist' },
  climate: { label: 'Climate outlook', cls: 'b-climate' },
};
const fmtDate = (s) => new Date(`${s}T00:00:00Z`).toLocaleDateString(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const val = (v, unit = '') => (v == null ? '—' : `${v}${unit}`);

function Chart({ chart }) {
  const common = { margin: { top: 8, right: 12, bottom: 0, left: -12 } };
  const tip = { contentStyle: { background: '#0e1a33', border: '1px solid #26406b', borderRadius: 8 }, labelStyle: { color: '#cfe6ff' } };
  if (chart.type === 'compare') {
    return (
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={chart.data} {...common}>
          <CartesianGrid stroke="#ffffff14" vertical={false} />
          <XAxis dataKey="label" stroke="#8aa4c8" /><YAxis stroke="#8aa4c8" unit="°" />
          <Tooltip {...tip} /><Legend />
          <Bar dataKey="tmax" name="Daytime high °C" fill="#ffb454" radius={[6, 6, 0, 0]} />
          <Bar dataKey="tmin" name="Night low °C" fill="#4cc9f0" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={chart.data} {...common}>
        <CartesianGrid stroke="#ffffff14" vertical={false} />
        <XAxis dataKey="date" stroke="#8aa4c8" tickFormatter={(d) => d.slice(5)} />
        <YAxis yAxisId="t" stroke="#8aa4c8" unit="°" />
        <YAxis yAxisId="p" orientation="right" stroke="#8aa4c8" unit="mm" />
        <Tooltip {...tip} /><Legend />
        <Bar yAxisId="p" dataKey="precip" name="Rain mm" fill="#3a86ff55" />
        <Line yAxisId="t" type="monotone" dataKey="tmax" name="High °C" stroke="#ffb454" strokeWidth={2.5} dot={{ r: 3 }} />
        <Line yAxisId="t" type="monotone" dataKey="tmin" name="Low °C" stroke="#4cc9f0" strokeWidth={2.5} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export default function ResultView({ result, onSave, saved, canSave }) {
  const s = result.summary;
  const m = MODE[result.mode];
  const metrics = [
    ['Rain chance', s.rainProbability != null ? `${Math.round(s.rainProbability * 100)}%` : '—'],
    [result.mode === 'climate' ? 'Avg daily rain' : 'Rain', val(s.precipMm, ' mm')],
    ['Wind', val(s.windKmh, ' km/h')],
    ['UV index', val(s.uvIndex)],
  ];
  return (
    <section className="result" aria-labelledby="result-title" tabIndex={-1} id="result">
      <div className="result-head">
        <div>
          <span className={`badge ${m.cls}`}>{m.label}</span>
          <h2 id="result-title">{result.place.name}{result.place.country ? `, ${result.place.country}` : ''}</h2>
          <p className="muted">{fmtDate(result.date)}</p>
        </div>
        {canSave && <button className="btn ghost" onClick={onSave} disabled={saved}>{saved ? '✓ Saved' : '☆ Save place'}</button>}
      </div>

      <div className="hero">
        <div className="hero-icon" aria-hidden="true">{ICONS[s.conditionKey] ?? '🌤️'}</div>
        <div>
          <div className="hero-cond">{s.condition}</div>
          <div className="hero-temp">{val(s.tempMax, '°')}<span> / {val(s.tempMin, '°')}C</span></div>
          {result.range && (
            <div className="muted small">Likely daytime high {result.range.tempMaxLow}–{result.range.tempMaxHigh}°C · night low {result.range.tempMinLow}–{result.range.tempMinHigh}°C (10th–90th percentile)</div>
          )}
          {result.baseline && (
            <div className="small delta">{result.baseline.deltaTmax >= 0 ? '▲' : '▼'} {Math.abs(result.baseline.deltaTmax)}°C vs the {result.baseline.label} average high ({result.baseline.tempMax}°C)</div>
          )}
        </div>
      </div>

      <dl className="metrics">
        {metrics.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
      </dl>

      <div className="card">
        <h3>{result.chart.type === 'compare' ? 'Then vs. outlook' : 'Surrounding days'}</h3>
        <Chart chart={result.chart} />
      </div>

      <div className="card narrative">
        <h3>
          Summary <span className="tag">{result.narrative.generatedBy === 'ai' ? '✨ AI-written' : 'Auto summary'}</span>
        </h3>
        <p>{result.narrative.text}</p>
      </div>

      <div className="card conf">
        <div><span className="muted small">Confidence</span><strong> {result.confidence.level}</strong></div>
        <p className="muted small">{result.confidence.note}</p>
        <p className="muted small">{result.disclaimer}</p>
        <p className="muted small">Source: {result.sources.join(' · ')}{result.cached ? ' · cached' : ''}</p>
      </div>
    </section>
  );
}
