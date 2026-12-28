import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, uniq, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

// A fresh customer, so the seed account's details and password never change
const newCustomer = async () => {
  const id = uniq();
  const email = `cust${id}@test.local`;
  const r = await call('POST', '/auth/register', null, {
    username: `cust${id}`, email, password: 'secret123', role: 'customer',
    fullName: 'Test Customer', phone: '0123456789', address: 'Ipoh'
  });
  assert.equal(r.status, 201, r.data?.message);
  return { email, token: await login(email, 'secret123') };
};

test('a customer updates their name, phone and address', async () => {
  const { token } = await newCustomer();
  const r = await call('PUT', '/users/profile', token, {
    fullName: '  Aisyah Rahman  ', phone: '+60 12-345 6789', address: '12 Jalan Bunga, Ipoh'
  });
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.user.fullName, 'Aisyah Rahman');
  assert.equal(r.data.user.password, undefined);

  const profile = (await call('GET', '/users/profile', token)).data;
  assert.equal(profile.fullName, 'Aisyah Rahman');
  assert.equal(profile.phone, '+60 12-345 6789');
  assert.equal(profile.address, '12 Jalan Bunga, Ipoh');
});

test('fields left out of the update stay as they were', async () => {
  const { token } = await newCustomer();
  const r = await call('PUT', '/users/profile', token, { phone: '0198887777' });
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.user.fullName, 'Test Customer');
  assert.equal(r.data.user.address, 'Ipoh');
});

test('profile updates are validated', async () => {
  const { token } = await newCustomer();
  const blankName = await call('PUT', '/users/profile', token, { fullName: '   ' });
  assert.equal(blankName.status, 400);
  assert.equal(blankName.data.message, 'Enter your full name');
  const badPhone = await call('PUT', '/users/profile', token, { phone: 'call me' });
  assert.equal(badPhone.status, 400);
  assert.equal(badPhone.data.message, 'Enter a valid phone number');
  const longAddress = await call('PUT', '/users/profile', token, { address: 'x'.repeat(301) });
  assert.equal(longAddress.status, 400);
  assert.equal(longAddress.data.message, 'Address must be 300 characters or fewer');
});

test('a customer cannot change their role or email through the profile', async () => {
  const { token, email } = await newCustomer();
  const r = await call('PUT', '/users/profile', token, { role: 'superadmin', email: 'other@test.local', fullName: 'Still Customer' });
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.user.role, 'customer');
  assert.equal(r.data.user.email, email);
});

test('a customer changes their password', async () => {
  const { token, email } = await newCustomer();
  // 400, not 401: a 401 would make the app think the session expired and sign the user out
  const wrong = await call('PUT', '/users/change-password', token, { currentPassword: 'nope1234', newPassword: 'newsecret1' });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.data.message, 'Current password is incorrect');
  const stillSignedIn = await call('GET', '/users/profile', token);
  assert.equal(stillSignedIn.status, 200);
  const short = await call('PUT', '/users/change-password', token, { currentPassword: 'secret123', newPassword: '123' });
  assert.equal(short.status, 400);
  const ok = await call('PUT', '/users/change-password', token, { currentPassword: 'secret123', newPassword: 'newsecret1' });
  assert.equal(ok.status, 200, ok.data?.message);

  const oldLogin = await call('POST', '/auth/login', null, { email, password: 'secret123' });
  assert.equal(oldLogin.status, 401);
  const newLogin = await call('POST', '/auth/login', null, { email, password: 'newsecret1' });
  assert.equal(newLogin.status, 200);
});

test('account routes need a signed-in user', async () => {
  assert.equal((await call('PUT', '/users/profile', null, { fullName: 'X' })).status, 401);
  assert.equal((await call('PUT', '/users/change-password', null, {})).status, 401);
});
