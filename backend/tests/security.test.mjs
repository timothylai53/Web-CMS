import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData } from './helpers.mjs';
import { createRateLimiter, RATE_LIMITS } from '../middleware/security.js';

after(cleanupTestData);

// A stand-in for Express: runs the middleware and records what it sent
const hit = (limiter, req) => {
  const res = { statusCode: 200, headers: {}, body: null };
  res.status = code => { res.statusCode = code; return res; };
  res.set = (name, value) => { res.headers[name] = value; return res; };
  res.json = body => { res.body = body; return res; };
  let passed = false;
  limiter(req, res, () => { passed = true; });
  return { passed, res };
};

test('the limiter lets a burst through, then refuses until the window ends', () => {
  let now = 0;
  const limiter = createRateLimiter({ windowMs: 60_000, max: 3, message: 'Slow down.', now: () => now });
  const req = { ip: '1.2.3.4' };
  assert.ok([1, 2, 3].every(() => hit(limiter, req).passed));
  const refused = hit(limiter, req);
  assert.equal(refused.passed, false);
  assert.equal(refused.res.statusCode, 429);
  assert.equal(refused.res.body.message, 'Slow down.');
  assert.equal(refused.res.headers['Retry-After'], '60');

  assert.ok(hit(limiter, { ip: '5.6.7.8' }).passed, 'each address has its own count');
  now = 60_000;
  assert.ok(hit(limiter, req).passed, 'a new window starts fresh');
});

test('signed-in limits count per account, not per address', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 1, message: 'x', perUser: true, now: () => 0 });
  assert.ok(hit(limiter, { ip: '1.1.1.1', user: { userId: 'a' } }).passed);
  assert.ok(hit(limiter, { ip: '1.1.1.1', user: { userId: 'b' } }).passed);
  assert.equal(hit(limiter, { ip: '2.2.2.2', user: { userId: 'a' } }).passed, false);
});

test('API responses carry the standard security headers', async () => {
  const res = await fetch(`${API}/health`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(res.headers.get('x-powered-by'), null);
});

test(`a customer can send at most ${RATE_LIMITS.quoteRequests.max} quote requests a minute`, async () => {
  const admin = await login(...ACCOUNTS.admin);
  const caterer = await createProvider(admin, { businessName: 'Busy Kitchen' });
  const customer = await createCustomer();
  const pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Busy pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
  const body = {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Spam', email: 'spam@test.local', phoneNumber: '0123',
    eventDate: '2027-12-18', eventTime: '12:00', location: 'Dewan', numberOfGuests: 20, selectedFoods: ['Nasi'], confirmDuplicate: true
  };
  for (let i = 0; i < RATE_LIMITS.quoteRequests.max; i += 1) {
    assert.equal((await call('POST', '/quotations', customer.token, body)).status, 201);
  }
  const refused = await call('POST', '/quotations', customer.token, body);
  assert.equal(refused.status, 429);
  assert.match(refused.data.message, /quote requests/);
});
