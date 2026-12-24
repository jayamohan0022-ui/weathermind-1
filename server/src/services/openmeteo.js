// Thin client for Open-Meteo (free, no API key). All network failures become HttpError(502).
import { HttpError } from '../utils/httpError.js';

const DAILY_VARS = {
  forecast: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,weather_code,uv_index_max',
  archive: 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,weather_code',
  climate: 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_mean',
};
const BASE = {
  forecast: 'https://api.open-meteo.com/v1/forecast',
  archive: 'https://archive-api.open-meteo.com/v1/archive',
  climate: 'https://climate-api.open-meteo.com/v1/climate',
};

export function createWeatherClient({ fetchImpl = fetch, climateModel, logger, timeoutMs = 10000 } = {}) {
  async function getJson(url) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      logger?.error({ err: err.message, host: new URL(url).host }, 'Open-Meteo request failed');
      throw new HttpError(502, 'UPSTREAM_ERROR', 'The weather data provider is unavailable. Please try again shortly.');
    }
  }

  return {
    async geocode(query) {
      const qs = new URLSearchParams({ name: query, count: '6', language: 'en', format: 'json' });
      const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${qs}`);
      return (data.results ?? []).map((r) => ({
        id: r.id, name: r.name, admin1: r.admin1 ?? null, country: r.country ?? null,
        lat: r.latitude, lon: r.longitude, timezone: r.timezone ?? null,
      }));
    },

    async daily(kind, { lat, lon, start, end }) {
      const qs = new URLSearchParams({
        latitude: String(lat), longitude: String(lon),
        start_date: start, end_date: end, daily: DAILY_VARS[kind],
      });
      if (kind !== 'climate') qs.set('timezone', 'auto');
      if (kind === 'climate') qs.set('models', climateModel);
      const data = await getJson(`${BASE[kind]}?${qs}`);
      const d = data.daily;
      if (!d?.time) throw new HttpError(502, 'UPSTREAM_ERROR', 'Unexpected response from the weather data provider.');
      return d.time.map((date, i) => ({
        date,
        tmax: d.temperature_2m_max?.[i] ?? null,
        tmin: d.temperature_2m_min?.[i] ?? null,
        precip: d.precipitation_sum?.[i] ?? null,
        rainProb: d.precipitation_probability_max?.[i] != null ? d.precipitation_probability_max[i] / 100 : null,
        wind: (d.wind_speed_10m_max ?? d.wind_speed_10m_mean)?.[i] ?? null,
        code: d.weather_code?.[i] ?? null,
        uv: d.uv_index_max?.[i] ?? null,
      }));
    },
  };
}
