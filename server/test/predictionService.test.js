import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createPredictionService } from '../src/services/predictionService.js';
import { templateNarrative, createNarrator } from '../src/services/narrator.js';
import { addDays } from '../src/services/analysis.js';

const NOW = new Date('2026-12-24T10:00:00Z');
const TODAY = '2026-12-24';

function makeWeather() {
  const calls = [];
  return {
    calls,
    async daily(kind, { start, end }) {
      calls.push({ kind, start, end });
      const rows = [];
      for (let d = start; d <= end; d = addDays(d, 1)) {
        const warm = kind === 'climate' && d >= '2025-01-01' ? 2 : 0; // projected warming after the baseline period
        rows.push({ date: d, tmax: 30 + warm, tmin: 22 + warm, precip: d.endsWith('5') ? 6 : 0, rainProb: kind === 'forecast' ? 0.2 : null, wind: 14, code: kind === 'forecast' ? 2 : null, uv: 7 });
      }
      return rows;
    },
  };
}
const setup = () => {
  const weather = makeWeather();
  const db = openDb(':memory:');
  const svc = createPredictionService({ db, weather, narrate: async (f) => ({ text: templateNarrative(f), generatedBy: 'template' }), now: () => NOW });
  return { weather, svc };
};
const input = (date) => ({ lat: 13.0827, lon: 80.2707, name: 'Chennai', country: 'India', date });

test('near-term date uses the forecast model', async () => {
  const { svc, weather } = setup();
  const r = await svc.predict(input('2026-12-27'));
  assert.equal(r.mode, 'forecast');
  assert.equal(weather.calls[0].kind, 'forecast');
  assert.ok(weather.calls[0].end <= addDays(TODAY, 15));
  assert.equal(r.summary.conditionKey, 'partly');
  assert.equal(r.chart.type, 'daily');
});

test('past date uses the reanalysis archive', async () => {
  const { svc, weather } = setup();
  const r = await svc.predict(input('2020-06-15'));
  assert.equal(r.mode, 'historical');
  assert.equal(weather.calls[0].kind, 'archive');
  assert.equal(r.confidence.level, 'Observed');
});

test('far-future date produces an honest climate outlook with baseline delta', async () => {
  const { svc } = setup();
  const r = await svc.predict(input('2031-07-04'));
  assert.equal(r.mode, 'climate');
  assert.equal(r.confidence.level, 'Outlook');
  assert.equal(r.baseline.deltaTmax, 2);
  assert.ok(r.range.tempMaxLow <= r.summary.tempMax && r.summary.tempMax <= r.range.tempMaxHigh);
  assert.match(r.disclaimer, /No one can forecast/);
  assert.equal(r.chart.data.length, 2);
  assert.equal(r.narrative.generatedBy, 'template');
});

test('results and baselines are cached', async () => {
  const { svc, weather } = setup();
  await svc.predict(input('2031-07-04'));
  const n = weather.calls.length;
  const again = await svc.predict(input('2031-07-04'));
  assert.equal(again.cached, true);
  assert.equal(weather.calls.length, n);
  await svc.predict(input('2032-01-10')); // new date, same place: baseline reused
  assert.equal(weather.calls.filter((c) => c.start === '2001-01-01').length, 1);
});

test('rejects dates outside the supported range', async () => {
  const { svc } = setup();
  await assert.rejects(() => svc.predict(input('2060-01-01')), { code: 'DATE_OUT_OF_RANGE' });
  await assert.rejects(() => svc.predict(input('1940-01-01')), { code: 'DATE_OUT_OF_RANGE' });
});

test('upstream failure surfaces as a clean error', async () => {
  const db = openDb(':memory:');
  const svc = createPredictionService({ db, weather: { daily: async () => [] }, narrate: async () => ({}), now: () => NOW });
  await assert.rejects(() => svc.predict(input('2026-12-27')), { code: 'NO_DATA' });
});

test('narrator falls back to the template when the AI call fails', async () => {
  const facts = { place: 'Chennai', date: '2031-07-04', mode: 'climate', summary: { condition: 'Showers likely', tempMin: 25, tempMax: 36, rainProbability: 0.4, precipMm: 3 }, baseline: null, confidence: { level: 'Outlook' } };
  const failing = createNarrator({ apiKey: 'k', model: 'm', fetchImpl: async () => { throw new Error('boom'); } });
  assert.equal((await failing(facts)).generatedBy, 'template');
  const ok = createNarrator({ apiKey: 'k', model: 'm', fetchImpl: async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: 'Hot and humid.' }] }) }) });
  assert.deepEqual(await ok(facts), { text: 'Hot and humid.', generatedBy: 'ai' });
  const noKey = createNarrator({});
  assert.equal((await noKey(facts)).generatedBy, 'template');
});
