import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { users, places, history, cache } from '../src/repo.js';

const fresh = () => {
  const db = openDb(':memory:');
  const a = users.create(db, 'a@example.com', 'h');
  const b = users.create(db, 'b@example.com', 'h');
  return { db, a, b };
};

test('emails are unique', () => {
  const { db } = fresh();
  assert.throws(() => users.create(db, 'a@example.com', 'h'));
});

test('users cannot see or delete each other\'s saved places (no IDOR)', () => {
  const { db, a, b } = fresh();
  const p = places.add(db, a, { name: 'Chennai', country: 'India', lat: 13.08, lon: 80.27 });
  assert.equal(places.list(db, b).length, 0);
  assert.equal(places.remove(db, b, p.id), false);
  assert.equal(places.list(db, a).length, 1);
  assert.equal(places.remove(db, a, p.id), true);
});

test('saving the same place twice does not duplicate', () => {
  const { db, a } = fresh();
  places.add(db, a, { name: 'Paris', lat: 48.85, lon: 2.35 });
  places.add(db, a, { name: 'Paris', lat: 48.85, lon: 2.35 });
  assert.equal(places.list(db, a).length, 1);
});

test('deleting a user cascades to their data', () => {
  const { db, a } = fresh();
  places.add(db, a, { name: 'Paris', lat: 48.85, lon: 2.35 });
  db.prepare('DELETE FROM users WHERE id = ?').run(a);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM saved_places').get().c, 0);
});

test('SQL injection strings are stored as inert data', () => {
  const { db, a } = fresh();
  places.add(db, a, { name: "x'); DROP TABLE users;--", lat: 1, lon: 2 });
  assert.equal(db.prepare('SELECT COUNT(*) c FROM users').get().c, 2);
});

test('history is ownership-scoped', () => {
  const { db, a, b } = fresh();
  history.add(db, a, { place: { name: 'Rome', lat: 41.9, lon: 12.5 }, date: '2030-05-01', mode: 'climate', summary: { condition: 'Sunny', tempMax: 25, tempMin: 15 } });
  const [row] = history.list(db, a);
  assert.equal(history.remove(db, b, row.id), false);
  assert.equal(history.remove(db, a, row.id), true);
});

test('cache honours expiry', () => {
  const { db } = fresh();
  cache.set(db, 'k', { v: 1 }, 10, 1000);
  assert.deepEqual(cache.get(db, 'k', 5000), { v: 1 });
  assert.equal(cache.get(db, 'k', 12000), null);
  assert.equal(cache.purgeExpired(db, 12000), 1);
});
