import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/services/analysis.js';

test('date helpers', () => {
  assert.equal(A.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(A.daysBetween('2026-12-24', '2027-12-24'), 365);
  assert.equal(A.dayOfYear('2026-01-01'), 1);
  assert.equal(A.dayOfYear('2026-12-31'), 365);
  assert.equal(A.circularDayDiff(2, 364), 3); // wraps around new year
});

test('percentile and mean', () => {
  assert.equal(A.mean([1, 2, 3]), 2);
  assert.equal(A.mean([]), null);
  assert.equal(A.percentile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(A.percentile([10, 20], 0.5), 15);
});

test('selectWindow wraps across the year boundary', () => {
  const rows = ['2030-12-30', '2031-01-03', '2031-06-01'].map((date) => ({ date }));
  const hit = A.selectWindow(rows, '2031-01-01', 7).map((r) => r.date);
  assert.deepEqual(hit, ['2030-12-30', '2031-01-03']);
});

test('summarize ignores incomplete rows and computes rain probability', () => {
  const s = A.summarize([
    { date: 'a', tmax: 30, tmin: 20, precip: 0 },
    { date: 'b', tmax: 32, tmin: 22, precip: 5 },
    { date: 'c', tmax: null, tmin: 21, precip: 9 },
  ]);
  assert.equal(s.n, 2);
  assert.equal(s.tmaxMean, 31);
  assert.equal(s.rainProb, 0.5);
  assert.equal(A.summarize([]), null);
});

test('classifyConditions thresholds', () => {
  assert.equal(A.classifyConditions({ tmax: 28, rainProb: 0.8 }), 'rain');
  assert.equal(A.classifyConditions({ tmax: 28, rainProb: 0.4 }), 'showers');
  assert.equal(A.classifyConditions({ tmax: -3, rainProb: 0.5 }), 'snow');
  assert.equal(A.classifyConditions({ tmax: 41, rainProb: 0 }), 'hot');
  assert.equal(A.classifyConditions({ tmax: 20, rainProb: 0, windKmh: 55 }), 'windy');
  assert.equal(A.classifyConditions({ tmax: 24, rainProb: 0.05 }), 'sunny');
});

test('wmoToKey', () => {
  assert.equal(A.wmoToKey(0), 'sunny');
  assert.equal(A.wmoToKey(63), 'rain');
  assert.equal(A.wmoToKey(95), 'storm');
  assert.equal(A.wmoToKey(null), null);
});

test('chooseMode boundaries', () => {
  assert.equal(A.chooseMode(-11), 'historical');
  assert.equal(A.chooseMode(-10), 'forecast');
  assert.equal(A.chooseMode(15), 'forecast');
  assert.equal(A.chooseMode(16), 'climate');
});

test('confidence never claims precision for long-range outlooks', () => {
  assert.equal(A.confidenceFor('forecast', 1).level, 'High');
  assert.equal(A.confidenceFor('forecast', 8).level, 'Medium');
  assert.equal(A.confidenceFor('climate', 400).level, 'Outlook');
  assert.ok(A.confidenceFor('climate', 400).score < 0.5);
});

test('climatology window average', () => {
  const rows = [];
  for (let y = 2001; y <= 2003; y++) rows.push({ date: `${y}-07-01`, tmax: 30 + (y - 2001), tmin: 20, precip: 0 });
  const clim = A.buildClimatology(rows);
  const w = A.climatologyWindow(clim, '2030-07-04', 7);
  assert.equal(w.tmax, 31);
});
