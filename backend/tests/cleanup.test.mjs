import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

test('cleanupTestData removes test accounts and their data', async () => {
  const admin = await login(...ACCOUNTS.admin);
  const caterer = await createProvider(admin);
  const pkg = await call('POST', '/menu/packages', caterer.token, { name: 'Cleanup pkg', price: 20, minPax: 10, maxPax: 100 });
  assert.equal(pkg.status, 201);

  const { users } = await cleanupTestData();
  assert.ok(users >= 1, `deleted ${users} users`);

  const list = await call('GET', '/admin/users', admin);
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.filter(user => /@test\.local$/i.test(user.email)), []);

  const shop = await call('GET', `/caterers/${caterer.id}`);
  assert.equal(shop.status, 404);
});
