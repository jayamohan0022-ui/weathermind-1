// Orchestrates data sources + analysis into one prediction result.
//  - historical (> 10 days ago):   ERA5 reanalysis archive
//  - forecast   (-10 .. +15 days): numerical weather prediction models
//  - climate    (> 15 days ahead): CMIP6 projections, summarised as a +/-7 day, +/-2 year window
//                                   and compared with a 2001-2020 baseline
import * as A from './analysis.js';
import { cache } from '../repo.js';
import { HttpError } from '../utils/httpError.js';

const BASELINE = { start: '2001-01-01', end: '2020-12-31', label: '2001–2020' };
const MAX_CLIMATE_YEAR = 2050;
const MIN_YEAR = 1950;

export function createPredictionService({ db, weather, narrate, now = () => new Date(), climateModel = 'EC_Earth3P_HR' }) {
  async function getBaseline(lat, lon) {
    const key = `baseline:${lat}:${lon}`;
    let clim = cache.get(db, key);
    if (!clim) {
      const rows = await weather.daily('climate', { lat, lon, start: BASELINE.start, end: BASELINE.end });
      clim = A.buildClimatology(rows);
      cache.set(db, key, clim, 30 * 86400);
    }
    return clim;
  }

  async function buildDaily(mode, { lat, lon, date, today }) {
    const start = A.addDays(date, -3);
    let end = A.addDays(date, 3);
    const maxEnd = mode === 'forecast' ? A.addDays(today, A.FORECAST_MAX_DAYS) : A.addDays(today, -8);
    if (end > maxEnd) end = maxEnd;

    const rows = (await weather.daily(mode === 'forecast' ? 'forecast' : 'archive', { lat, lon, start, end }))
      .filter((r) => r.tmax != null && r.tmin != null);
    const t = rows.find((r) => r.date === date);
    if (!t) throw new HttpError(502, 'NO_DATA', 'No weather data is available for that place and date.');

    const precipMm = t.precip ?? 0;
    const rainProbability = t.rainProb ?? (precipMm >= 1 ? 1 : 0);
    const key = A.wmoToKey(t.code) ??
      A.classifyConditions({ tmax: t.tmax, rainProb: rainProbability, precipMm, windKmh: t.wind ?? 0 });
    return {
      summary: {
        conditionKey: key, condition: A.CONDITIONS[key] ?? 'Mixed',
        tempMax: A.round1(t.tmax), tempMin: A.round1(t.tmin), tempAvg: A.round1((t.tmax + t.tmin) / 2),
        precipMm: A.round1(precipMm), rainProbability: A.round2(rainProbability),
        windKmh: A.round1(t.wind), uvIndex: A.round1(t.uv),
      },
      range: null, baseline: null,
      chart: { type: 'daily', data: rows.map((r) => ({ date: r.date, tmax: A.round1(r.tmax), tmin: A.round1(r.tmin), precip: A.round1(r.precip ?? 0) })) },
      sources: [mode === 'forecast' ? 'Open-Meteo numerical weather forecast' : 'Open-Meteo ERA5 reanalysis archive'],
    };
  }

  async function buildClimate({ lat, lon, date }) {
    const year = Number(date.slice(0, 4));
    const y0 = Math.max(MIN_YEAR, year - 2), y1 = Math.min(MAX_CLIMATE_YEAR, year + 2);
    const rows = await weather.daily('climate', { lat, lon, start: `${y0}-01-01`, end: `${y1}-12-31` });
    const s = A.summarize(A.selectWindow(rows, date, 7));
    if (!s) throw new HttpError(502, 'NO_DATA', 'No climate projection is available for that place and date.');
    const base = A.climatologyWindow(await getBaseline(lat, lon), date, 7);

    const key = A.classifyConditions({ tmax: s.tmaxMean, rainProb: s.rainProb, precipMm: s.precipMean, windKmh: s.windMean ?? 0 });
    const baseline = base && {
      label: BASELINE.label,
      tempMax: A.round1(base.tmax), tempMin: A.round1(base.tmin),
      deltaTmax: A.round1(s.tmaxMean - base.tmax), deltaTmin: A.round1(s.tminMean - base.tmin),
    };
    return {
      summary: {
        conditionKey: key, condition: A.CONDITIONS[key],
        tempMax: A.round1(s.tmaxMean), tempMin: A.round1(s.tminMean), tempAvg: A.round1((s.tmaxMean + s.tminMean) / 2),
        precipMm: A.round1(s.precipMean), rainProbability: A.round2(s.rainProb),
        windKmh: A.round1(s.windMean), uvIndex: null,
      },
      range: { tempMaxLow: A.round1(s.tmaxP10), tempMaxHigh: A.round1(s.tmaxP90), tempMinLow: A.round1(s.tminP10), tempMinHigh: A.round1(s.tminP90) },
      baseline,
      chart: {
        type: 'compare',
        data: [
          ...(baseline ? [{ label: `${BASELINE.label} average`, tmax: baseline.tempMax, tmin: baseline.tempMin }] : []),
          { label: `${year} outlook`, tmax: A.round1(s.tmaxMean), tmin: A.round1(s.tminMean) },
        ],
      },
      sources: [`Open-Meteo Climate API (CMIP6 model ${climateModel})`],
    };
  }

  return {
    async predict({ lat, lon, name, country, date }) {
      const year = Number(date.slice(0, 4));
      if (year < MIN_YEAR || year > MAX_CLIMATE_YEAR)
        throw new HttpError(400, 'DATE_OUT_OF_RANGE', `Date must be between ${MIN_YEAR} and ${MAX_CLIMATE_YEAR}.`);

      lat = A.round2(lat); lon = A.round2(lon);
      const today = A.formatDate(now());
      const daysAhead = A.daysBetween(today, date);
      const mode = A.chooseMode(daysAhead);
      const place = { name: name || `${lat}, ${lon}`, country: country ?? null, lat, lon };

      const cacheKey = `pred:${mode}:${lat}:${lon}:${date}:${mode === 'forecast' ? today : ''}`;
      const hit = cache.get(db, cacheKey, now().getTime());
      if (hit) return { ...hit, place, cached: true };

      const built = mode === 'climate'
        ? await buildClimate({ lat, lon, date })
        : await buildDaily(mode, { lat, lon, date, today });

      const confidence = A.confidenceFor(mode, daysAhead);
      const result = {
        place, date, mode, daysAhead, ...built, confidence,
        disclaimer: mode === 'climate'
          ? 'No one can forecast a specific day this far ahead. This is a climate-model outlook of typical conditions for that time of year.'
          : mode === 'forecast' ? 'Forecast accuracy decreases with lead time.' : 'Historical data from reanalysis; may differ slightly from local station records.',
        generatedAt: now().toISOString(), cached: false,
      };
      result.narrative = await narrate({
        place: place.name, date, mode, summary: result.summary, range: result.range,
        baseline: result.baseline, confidence: result.confidence,
      });
      cache.set(db, cacheKey, result, mode === 'forecast' ? 3600 : 86400, now().getTime());
      return result;
    },
  };
}
