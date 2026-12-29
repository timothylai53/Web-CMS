import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, uniq, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

const register = async (overrides = {}) => {
  const id = uniq();
  const account = { username: `user${id}`, email: `user${id}@test.local`, password: 'secret123', role: 'customer', ...overrides };
  const r = await call('POST', '/auth/register', null, account);
  return { ...account, status: r.status, message: r.data?.message };
};
const signIn = (email, password) => call('POST', '/auth/login', null, { email, password });

test('customers can sign in with their username, as the sign-in form offers', async () => {
  const account = await register();
  assert.equal(account.status, 201, account.message);
  const r = await signIn(account.username, 'secret123');
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.user.email, account.email);
});

test('a username is matched exactly, never as a pattern', async () => {
  const r = await signIn('.*', 'secret123');
  assert.equal(r.status, 401);
});

test('usernames cannot contain @, so they never look like an email', async () => {
  const account = await register({ username: `odd${uniq()}@name` });
  assert.equal(account.status, 400);
  assert.equal(account.message, 'Usernames cannot contain @');
});

test('wrong passwords count towards the same lock whether you type the username or the email', async () => {
  const account = await register();
  for (let i = 0; i < 3; i++) await signIn(account.username, 'wrong-guess');
  for (let i = 0; i < 2; i++) await signIn(account.email, 'wrong-guess');
  assert.equal((await signIn(account.username, 'secret123')).status, 429);
});
