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

const activity = async (query = '') => {
  const r = await call('GET', `/admin/activity${query}`, admin);
  assert.equal(r.status, 200, r.data?.message);
  return r.data;
};

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

test('range is validated', async () => {
  const bad = await call('GET', '/admin/activity?range=7y', admin);
  assert.equal(bad.status, 400);
  assert.equal(bad.data.message, 'range must be 30d, 90d or 12m');
  assert.equal((await activity()).range, '30d');
  assert.equal((await activity('?range=12m')).range, '12m');
});

test('monthly always has six months, oldest first', async () => {
  const { monthly } = await activity('?range=90d');
  assert.equal(monthly.length, 6);
  for (let i = 1; i < monthly.length; i++) assert.ok(monthly[i - 1].month < monthly[i].month, 'ascending');
  assert.equal(monthly.at(-1).month, currentMonth());
  for (const entry of monthly) {
    assert.equal(typeof entry.paidValue, 'number');
    assert.equal(typeof entry.paidOrders, 'number');
  }
});

test('activity counts a new paid order and ignores unpaid', async () => {
  const before = (await activity()).totals;
  const caterer = await newCaterer();
  const paid = await placeOrder(caterer, 1200);
  const unpaid = await placeOrder(caterer, 300);
  await markPaid(caterer, paid);

  const after = await activity();
  assert.equal(after.totals.paidOrders, before.paidOrders + 1);
  assert.equal(after.totals.orders, before.orders + 2);
  assert.equal(after.totals.paidValue, before.paidValue + paid.totalAmount);
  assert.equal(after.totals.averageOrder, Math.round((after.totals.paidValue / after.totals.paidOrders) * 100) / 100);

  const recent = after.recentOrders.filter(order => [paid._id, unpaid._id].includes(order.id));
  assert.equal(recent.length, 2);
  for (const order of recent) {
    assert.match(order.businessName, /^Test Biz/);
    assert.equal(order.catererId, caterer.id);
    assert.ok(!('customerEmail' in order) && !('customerPhone' in order), 'no customer contact details');
  }
  assert.ok(after.recentOrders.length <= 8);
  assert.ok(after.topCaterers.length <= 5);
  for (const top of after.topCaterers) assert.equal(typeof top.paidValue, 'number');
  assert.ok(after.recentReviews.length <= 6);
  assert.ok(Array.isArray(after.byStatus));
});

test('activity is super-admin only', async () => {
  const caterer = await createProvider(admin);
  const r = await call('GET', '/admin/activity', caterer.token);
  assert.equal(r.status, 403);
});

const caterers = async () => {
  const r = await call('GET', '/admin/caterers', admin);
  assert.equal(r.status, 200, r.data?.message);
  return r.data;
};

test('caterer with no orders shows zeros', async () => {
  const caterer = await createProvider(admin);
  const row = (await caterers()).find(item => item.id === caterer.id);
  assert.ok(row, 'new caterer listed');
  assert.equal(row.orders, 0);
  assert.equal(row.paidOrders, 0);
  assert.equal(row.paidValue, 0);
  assert.equal(row.reviewCount, 0);
  assert.equal(row.rating, null);
  assert.equal(row.isActive, true);
  assert.equal(row.email, caterer.email);
});

test('caterer stats count orders and paid value', async () => {
  const caterer = await newCaterer();
  const paid = await placeOrder(caterer, 700);
  await placeOrder(caterer, 200);
  await markPaid(caterer, paid);
  const row = (await caterers()).find(item => item.id === caterer.id);
  assert.equal(row.orders, 2);
  assert.equal(row.paidOrders, 1);
  assert.equal(row.paidValue, paid.totalAmount);
});

test('caterers excludes pending and private fields', async () => {
  const pending = await createProvider(admin, { approve: false });
  const list = await caterers();
  assert.ok(!list.some(item => item.id === pending.id), 'pending caterer hidden');
  for (const item of list) {
    for (const key of ['password', 'bankAccount', 'resetPasswordTokenHash']) assert.ok(!(key in item), key);
  }
});

test('caterers is super-admin only', async () => {
  const r = await call('GET', '/admin/caterers', customer);
  assert.equal(r.status, 403);
});

test('an order paid and then cancelled never counts as paid value', async () => {
  const caterer = await newCaterer();
  const order = await placeOrder(caterer, 700);
  const statsBefore = await statistics();
  const monthBefore = (await activity('?range=12m')).monthly.find(m => m.month === currentMonth()).paidValue;
  await markPaid(caterer, order);
  const cancel = await call('PUT', `/orders/${order._id}/cancel`, customer);
  assert.equal(cancel.status, 200, cancel.data?.message);

  assert.equal((await statistics()).paidValueThisMonth, statsBefore.paidValueThisMonth);
  const after = await activity('?range=12m');
  assert.equal(after.monthly.find(m => m.month === currentMonth()).paidValue, monthBefore);
  assert.ok(!after.topCaterers.some(c => c.id === caterer.id), 'not a top caterer');
  const row = (await call('GET', '/admin/caterers', admin)).data.find(c => c.id === caterer.id);
  assert.equal(row.paidValue, 0);
  assert.equal(row.paidOrders, 0);
  assert.equal(row.orders, 1);
});
