import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let caterer, customer, pkg, other;
const QUOTE = {
  customerName: 'Hana', email: 'hana@test.local', phoneNumber: '0123',
  eventDate: '2027-10-16', eventTime: '12:00', location: 'Dewan Kajang', numberOfGuests: 40, selectedFoods: ['Nasi Lemak']
};
const ask = (body = {}, token = customer.token) => call('POST', '/quotations', token, { providerId: caterer.id, packageId: pkg._id, ...QUOTE, ...body });

before(async () => {
  const admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Twice Kitchen' });
  customer = await createCustomer({ fullName: 'Hana' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Twice pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
  other = (await call('POST', '/menu/packages', caterer.token, { name: 'Other pkg', price: 25, minPax: 10, maxPax: 200 })).data.package;
});

test('asking again for the same package and day points to the open request, unless the customer insists', async () => {
  const first = (await ask()).data.quotation;
  const again = await ask({ eventTime: '19:00' });
  assert.equal(again.status, 409);
  assert.equal(again.data.code, 'duplicate-request');
  assert.equal(again.data.duplicateOf, first._id);
  assert.match(again.data.message, new RegExp(`Twice Kitchen.*${first.quotationId}`));

  const insisted = await ask({ eventTime: '19:00', confirmDuplicate: true });
  assert.equal(insisted.status, 201, insisted.data?.message);
});

test('a different package, a different day, or a closed request is not a repeat', async () => {
  const declined = (await ask({ eventDate: '2027-10-23' })).data.quotation;
  assert.equal((await ask({ eventDate: '2027-10-23', packageId: other._id })).status, 201);
  assert.equal((await ask({ eventDate: '2027-10-30' })).status, 201);
  await call('PUT', `/quotations/${declined._id}/reject`, customer.token);
  assert.equal((await ask({ eventDate: '2027-10-23' })).status, 201);

  const someoneElse = await createCustomer();
  assert.equal((await ask({}, someoneElse.token)).status, 201, 'other customers are unaffected');
});
