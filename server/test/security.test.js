import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { csrfGuard } from '../src/middleware/csrf.js';
import { HttpError } from '../src/utils/httpError.js';

test('password hashes are salted and verify correctly', async () => {
  const a = await hashPassword('correct horse 9');
  const b = await hashPassword('correct horse 9');
  assert.notEqual(a, b);
  assert.ok(a.startsWith('scrypt$'));
  assert.equal(await verifyPassword('correct horse 9', a), true);
  assert.equal(await verifyPassword('wrong password 1', a), false);
  assert.equal(await verifyPassword('x', 'garbage'), false);
});

const run = (req) => {
  let err;
  csrfGuard('http://localhost:5173')({ method: 'POST', get: (h) => req[h.toLowerCase()], ...req.base }, {}, (e) => { err = e; });
  return err;
};

test('csrf guard blocks missing header and foreign origins, allows safe methods', () => {
  assert.ok(run({})  instanceof HttpError);
  assert.ok(run({ 'x-requested-with': 'weathermind', origin: 'https://evil.example' }) instanceof HttpError);
  assert.equal(run({ 'x-requested-with': 'weathermind', origin: 'http://localhost:5173' }), undefined);
  assert.equal(run({ 'x-requested-with': 'weathermind', origin: 'https://app.example', host: 'app.example' }), undefined);
  assert.ok(run({ 'x-requested-with': 'weathermind', origin: 'https://evil.example', host: 'app.example' }) instanceof HttpError);
  assert.equal(run({ 'x-requested-with': 'weathermind' }), undefined);
  let err = 'unset';
  csrfGuard('x')({ method: 'GET', get: () => undefined }, {}, (e) => { err = e; });
  assert.equal(err, undefined);
});
