// Pure functions: date maths, statistics and condition classification. No I/O, fully unit-tested.

export const round1 = (n) => (n == null || Number.isNaN(n) ? null : Math.round(n * 10) / 10);
export const round2 = (n) => Math.round(n * 100) / 100;
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

export function percentile(arr, p) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

// ---- dates (ISO yyyy-mm-dd strings, UTC) ----
export const parseDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const formatDate = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => {
  const d = parseDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return formatDate(d);
};
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const dayOfYear = (s) => daysBetween(`${s.slice(0, 4)}-01-01`, s) + 1;
export const circularDayDiff = (a, b) => {
  const d = Math.abs(a - b);
  return Math.min(d, 365 - d);
};
export const selectWindow = (rows, targetDate, halfWidth = 7) => {
  const t = dayOfYear(targetDate);
  return rows.filter((r) => circularDayDiff(dayOfYear(r.date), t) <= halfWidth);
};

// ---- statistics ----
export function summarize(rows) {
  const v = rows.filter((r) => r.tmax != null && r.tmin != null);
  if (!v.length) return null;
  const tmax = v.map((r) => r.tmax), tmin = v.map((r) => r.tmin);
  const precip = v.map((r) => r.precip ?? 0);
  const wind = v.map((r) => r.wind).filter((x) => x != null);
  return {
    n: v.length,
    tmaxMean: mean(tmax), tminMean: mean(tmin),
    tmaxP10: percentile(tmax, 0.1), tmaxP90: percentile(tmax, 0.9),
    tminP10: percentile(tmin, 0.1), tminP90: percentile(tmin, 0.9),
    precipMean: mean(precip),
    rainProb: precip.filter((p) => p >= 1).length / precip.length,
    windMean: wind.length ? mean(wind) : null,
  };
}

// Mean daily climatology by day-of-year from multi-year rows -> { [doy]: {tmax,tmin,precip} }
export function buildClimatology(rows) {
  const buckets = {};
  for (const r of rows) {
    if (r.tmax == null || r.tmin == null) continue;
    const k = dayOfYear(r.date);
    (buckets[k] ??= { tmax: [], tmin: [], precip: [] });
    buckets[k].tmax.push(r.tmax);
    buckets[k].tmin.push(r.tmin);
    buckets[k].precip.push(r.precip ?? 0);
  }
  const out = {};
  for (const [k, b] of Object.entries(buckets)) {
    out[k] = { tmax: mean(b.tmax), tmin: mean(b.tmin), precip: mean(b.precip) };
  }
  return out;
}

export function climatologyWindow(clim, targetDate, halfWidth = 7) {
  const t = dayOfYear(targetDate);
  const hits = Object.entries(clim)
    .filter(([k]) => circularDayDiff(Number(k), t) <= halfWidth)
    .map(([, v]) => v);
  if (!hits.length) return null;
  return {
    tmax: mean(hits.map((h) => h.tmax)),
    tmin: mean(hits.map((h) => h.tmin)),
    precip: mean(hits.map((h) => h.precip)),
  };
}

// ---- classification ----
export const CONDITIONS = {
  sunny: 'Mostly sunny', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog',
  showers: 'Showers likely', rain: 'Rainy', storm: 'Thunderstorms', snow: 'Snow',
  windy: 'Windy', hot: 'Very hot', freezing: 'Freezing',
};

export function classifyConditions({ tmax, rainProb = 0, precipMm = 0, windKmh = 0 }) {
  if (tmax <= 0 && rainProb >= 0.3) return 'snow';
  if (rainProb >= 0.6 || precipMm >= 10) return 'rain';
  if (rainProb >= 0.3) return 'showers';
  if (tmax >= 38) return 'hot';
  if (tmax <= 0) return 'freezing';
  if (windKmh >= 40) return 'windy';
  if (rainProb >= 0.15) return 'partly';
  return 'sunny';
}

export function wmoToKey(code) {
  if (code == null) return null;
  if (code === 0) return 'sunny';
  if (code <= 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'showers';
  if (code >= 61 && code <= 67) return 'rain';
  if (code >= 71 && code <= 77) return 'snow';
  if (code >= 80 && code <= 82) return 'showers';
  if (code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'partly';
}

// ---- horizon & confidence ----
export const FORECAST_MAX_DAYS = 15;
export const HISTORICAL_CUTOFF_DAYS = -10;

export function chooseMode(daysAhead) {
  if (daysAhead < HISTORICAL_CUTOFF_DAYS) return 'historical';
  if (daysAhead <= FORECAST_MAX_DAYS) return 'forecast';
  return 'climate';
}

export function confidenceFor(mode, daysAhead) {
  if (mode === 'historical')
    return { level: 'Observed', score: 1, note: 'Based on reanalysis of past observations.' };
  if (mode === 'forecast') {
    const d = Math.max(0, daysAhead);
    if (d <= 2) return { level: 'High', score: 0.9, note: 'Short-range numerical forecast.' };
    if (d <= 5) return { level: 'High', score: 0.8, note: 'Medium-range numerical forecast.' };
    if (d <= 9) return { level: 'Medium', score: 0.6, note: 'Accuracy falls noticeably after about a week.' };
    return { level: 'Low', score: 0.4, note: 'Extended-range forecast; treat as a trend, not a promise.' };
  }
  return {
    level: 'Outlook',
    score: 0.25,
    note: 'Describes typical conditions for that time of year in a changing climate, not the specific day.',
  };
}
