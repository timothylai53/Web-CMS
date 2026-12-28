import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, uniq, ACCOUNTS, createProvider, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let admin, customer;

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
});

// A caterer with one package, ready to take orders
const newCaterer = async () => {
  const caterer = await createProvider(admin);
  const pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Admin test pkg', price: 25, minPax: 10, maxPax: 300 })).data.package;
  return { ...caterer, pkg };
};

// Customer quote -> caterer prices it -> customer accepts -> manual-transfer order
const placeOrder = async (caterer, quotedAmount = 800) => {
  const quotation = (await call('POST', '/quotations', customer, {
    providerId: caterer.id, packageId: caterer.pkg._id, customerName: 'Jane Customer', email: 'customer@example.com',
    phoneNumber: '0123', eventDate: '2027-10-01', eventTime: '12:00', location: 'Ipoh', numberOfGuests: 40
  })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  const order = (await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
  assert.ok(order?._id, 'order created');
  return order;
};

const markPaid = async (caterer, order) => {
  const r = await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'paid' });
  assert.equal(r.status, 200, `mark paid: ${r.data?.message}`);
};

const statistics = async () => {
  const r = await call('GET', '/admin/statistics', admin);
  assert.equal(r.status, 200);
  return r.data;
};

test('statistics counts pending change requests', async () => {
  const before = await statistics();
  assert.equal(typeof before.pendingChangeRequests, 'number');
  const caterer = await newCaterer();
  const r = await call('PUT', '/provider/profile/branding', caterer.token, { businessName: `Renamed ${uniq()}` });
  assert.equal(r.status, 200, r.data?.message);
  const after = await statistics();
  assert.equal(after.pendingChangeRequests, before.pendingChangeRequests + 1);
});

test('statistics paid value this month counts paid orders only', async () => {
  const caterer = await newCaterer();
  const paid = await placeOrder(caterer, 900);
  await placeOrder(caterer, 400);
  const before = await statistics();
  assert.equal(typeof before.paidValueThisMonth, 'number');
  await markPaid(caterer, paid);
  const after = await statistics();
  assert.equal(after.paidValueThisMonth, before.paidValueThisMonth + paid.totalAmount);
});

test('statistics is super-admin only', async () => {
  const r = await call('GET', '/admin/statistics', customer);
  assert.equal(r.status, 403);
});
