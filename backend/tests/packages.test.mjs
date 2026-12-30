import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, visible, hidden, visiblePkg, hiddenPkg;

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);

  visible = await createProvider(admin, { businessName: 'Visible Kitchen' });
  visiblePkg = (await call('POST', '/menu/packages', visible.token, { name: 'Visible pkg', price: 30, minPax: 20, maxPax: 100 })).data.package;
  await call('POST', '/menu/foods', visible.token, { name: 'Nasi Minyak', category: 'rice', packageIds: [visiblePkg._id] });

  hidden = await createProvider(admin, { businessName: 'Hidden Kitchen' });
  hiddenPkg = (await call('POST', '/menu/packages', hidden.token, { name: 'Hidden pkg', price: 30, minPax: 20, maxPax: 100 })).data.package;
  const toggled = await call('PUT', `/admin/users/${hidden.id}/toggle-status`, admin);
  assert.equal(toggled.status, 200, 'caterer deactivated');
});

test('package list excludes deactivated caterers', async () => {
  const { status, data } = await call('GET', '/menu/packages');
  assert.equal(status, 200);
  assert.ok(data.some(p => p._id === visiblePkg._id));
  assert.ok(!data.some(p => p._id === hiddenPkg._id));
  const byProvider = await call('GET', `/menu/packages?providerId=${hidden.id}`);
  assert.deepEqual(byProvider.data, []);
});

test('package list never exposes caterer email', async () => {
  const { status, data } = await call('GET', '/menu/packages');
  assert.equal(status, 200);
  const list = Array.isArray(data) ? data : data.packages;
  const mine = list.find(p => String(p._id) === String(visiblePkg._id));
  assert.ok(mine, 'visible package is listed');
  assert.equal(mine.providerId.businessName, 'Visible Kitchen');
  for (const pkg of list) assert.ok(!('email' in (pkg.providerId || {})), 'no email in public list');
});

test('package detail of a deactivated caterer is 404', async () => {
  const { status } = await call('GET', `/menu/packages/${hiddenPkg._id}`);
  assert.equal(status, 404);
});

test('package detail includes caterer and foods', async () => {
  const { status, data } = await call('GET', `/menu/packages/${visiblePkg._id}`);
  assert.equal(status, 200);
  assert.equal(data.providerId.businessName, 'Visible Kitchen');
  assert.ok('logo' in data.providerId);
  assert.ok(!('email' in data.providerId));
  assert.ok(Array.isArray(data.foods));
  assert.ok(data.foods.some(f => f.name === 'Nasi Minyak'));
});

test('caterer bank details need sign-in', async () => {
  const anon = await call('GET', `/provider/public/${visible.id}`);
  assert.equal(anon.status, 401);
  const signedIn = await call('GET', `/provider/public/${visible.id}`, customer);
  assert.equal(signedIn.status, 200);
});

test('a big-group price must be lower than the normal price per guest', async () => {
  const discount = { discountEnabled: true, discountMinPax: 80 };
  const higher = await call('POST', '/menu/packages', visible.token, { name: 'Pricey groups', price: 30, minPax: 20, maxPax: 200, ...discount, discountedPrice: 35 });
  assert.equal(higher.status, 400);
  assert.match(higher.data.message, /lower than the normal price/);

  const edit = await call('PUT', `/menu/packages/${visiblePkg._id}`, visible.token, { ...discount, discountedPrice: 30 });
  assert.equal(edit.status, 400, 'same as the normal price is no discount');

  const lower = await call('PUT', `/menu/packages/${visiblePkg._id}`, visible.token, { ...discount, discountedPrice: 26 });
  assert.equal(lower.status, 200, lower.data?.message);
});

test('a lump-sum package can charge extra guests less than the package price', async () => {
  const r = await call('POST', '/menu/packages', visible.token, {
    name: 'Lump extras', price: 1800, minPax: 100, maxPax: 150, isLumpSumPackage: true, discountEnabled: true, discountMinPax: 101, discountedPrice: 15
  });
  assert.equal(r.status, 201, r.data?.message);
});
