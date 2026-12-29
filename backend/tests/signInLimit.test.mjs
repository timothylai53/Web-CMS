import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { lockout } from '../utils/signInLimit.js';
import { call, login, uniq, cleanupTestData, withDb, ACCOUNTS } from './helpers.mjs';

after(cleanupTestData);

const MINUTE = 60 * 1000;
const now = Date.parse('2026-12-29T10:00:00Z');
const ago = minutes => new Date(now - minutes * MINUTE);
const rule = { now, max: 5, windowMs: 15 * MINUTE };

test('a few failed sign-ins do not lock anything', () => {
  assert.deepEqual(lockout([ago(1), ago(2), ago(3), ago(4)], rule), { locked: false, retryAfterMs: 0 });
});

test('the fifth failure in the window locks until the oldest of them is 15 minutes old', () => {
  const result = lockout([ago(1), ago(2), ago(3), ago(4), ago(10)], rule);
  assert.equal(result.locked, true);
  assert.equal(result.retryAfterMs, 5 * MINUTE);
});

test('failures older than the window are forgotten', () => {
  assert.equal(lockout([ago(1), ago(2), ago(3), ago(4), ago(16), ago(20)], rule).locked, false);
});

test('only the most recent failures decide when the lock lifts', () => {
  const result = lockout([ago(14), ago(1), ago(2), ago(3), ago(4), ago(5)], rule);
  assert.equal(result.retryAfterMs, 10 * MINUTE);
});

// Against the running API

const newCustomer = async () => {
  const id = uniq();
  const email = `lock${id}@test.local`;
  const r = await call('POST', '/auth/register', null, {
    username: `lock${id}`, email, password: 'secret123', role: 'customer',
    fullName: 'Lock Test', phone: '0123456789', address: 'Ipoh'
  });
  assert.equal(r.status, 201, r.data?.message);
  return email;
};
const signIn = (email, password) => call('POST', '/auth/login', null, { email, password });

test('five wrong passwords lock the account for a while, even with the right password', async () => {
  const email = await newCustomer();
  for (let i = 0; i < 5; i++) assert.equal((await signIn(email, 'wrong-guess')).status, 401);

  const res = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret123' })
  });
  assert.equal(res.status, 429);
  assert.match((await res.json()).message, /^Too many failed sign-ins\. Try again in 15 minutes\.$/);
  assert.ok(Number(res.headers.get('retry-after')) > 14 * 60);
});

test('a lock on one account does not stop other people signing in', async () => {
  const email = await newCustomer();
  for (let i = 0; i < 5; i++) await signIn(email, 'wrong-guess');
  assert.ok(await login(...ACCOUNTS.customer));
});

test('signing in successfully clears earlier failures', async () => {
  const email = await newCustomer();
  for (let i = 0; i < 4; i++) await signIn(email, 'wrong-guess');
  assert.equal((await signIn(email, 'secret123')).status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await signIn(email, 'wrong-guess')).status, 401);
  assert.equal((await signIn(email, 'secret123')).status, 200);
});

test('an email address in a different case counts as the same account', async () => {
  const email = await newCustomer();
  for (let i = 0; i < 5; i++) await signIn(email.toUpperCase(), 'wrong-guess');
  assert.equal((await signIn(email, 'secret123')).status, 429);
});

// Forgot password: one reset email per account per minute, so nobody can flood an inbox

const resetState = email => withDb(async () => {
  const { default: User } = await import('../models/User.js');
  return User.findOne({ email }).select('resetPasswordTokenHash resetPasswordExpiresAt').lean();
});

test('asking for a second reset link within a minute sends nothing new', async () => {
  const email = await newCustomer();
  const first = await call('POST', '/auth/forgot-password', null, { email });
  const issued = await resetState(email);
  const second = await call('POST', '/auth/forgot-password', null, { email });

  assert.equal(second.status, 200);
  assert.equal(second.data.message, first.data.message);
  assert.equal((await resetState(email)).resetPasswordTokenHash, issued.resetPasswordTokenHash);
});

test('a minute later, a new reset link is sent', async () => {
  const email = await newCustomer();
  await call('POST', '/auth/forgot-password', null, { email });
  // Pretend the first link was sent two minutes ago
  const issued = await withDb(async () => {
    const { default: User } = await import('../models/User.js');
    await User.updateOne({ email }, { $set: { resetPasswordExpiresAt: new Date(Date.now() + 28 * 60 * 1000) } });
    return (await User.findOne({ email }).lean()).resetPasswordTokenHash;
  });
  await call('POST', '/auth/forgot-password', null, { email });
  assert.notEqual((await resetState(email)).resetPasswordTokenHash, issued);
});

// Last on purpose: it locks this machine's address until the clean-up after this file
test('thirty failed sign-ins from one address lock that address, whatever the emails', async () => {
  for (let i = 0; i < 30; i++) await signIn(`ghost${uniq()}@test.local`, 'wrong-guess');
  const res = await signIn(ACCOUNTS.customer[0], ACCOUNTS.customer[1]);
  assert.equal(res.status, 429);
});
