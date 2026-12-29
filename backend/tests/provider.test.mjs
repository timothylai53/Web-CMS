import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let admin, caterer;
before(async () => {
  admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin);
});

test('saving the shop profile never changes the sign-in email', async () => {
  const r = await call('PUT', '/provider/profile/branding', caterer.token, {
    email: 'Someone.Else@Example.com', aboutUs: 'Home cooking for every event.'
  });
  assert.equal(r.status, 200, r.data?.message);

  const profile = (await call('GET', '/provider/profile', caterer.token)).data.profile;
  assert.equal(profile.email, caterer.email);
  assert.equal(profile.aboutUs, 'Home cooking for every event.');
  assert.ok(await login(caterer.email, 'secret123'));
});

test('bank details are only given out for live caterers', async () => {
  const customer = await login(...ACCOUNTS.customer);
  const customerId = (await call('GET', '/users/profile', customer)).data._id;

  for (const path of [`/payment/${customerId}`, `/provider/public/${customerId}`]) {
    assert.equal((await call('GET', path, customer)).status, 404, path);
  }
  for (const path of [`/payment/${caterer.id}`, `/provider/public/${caterer.id}`]) {
    assert.equal((await call('GET', path, customer)).status, 200, path);
  }
});
