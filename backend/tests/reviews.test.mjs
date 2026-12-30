import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, uniq, ACCOUNTS, createProvider, cleanupTestData, readyToComplete } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, caterer, order;

// Customer -> quotation -> quoted -> accepted -> order (manual transfer)
before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
  caterer = await createProvider(admin);
  const pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Review pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
  const quotation = (await call('POST', '/quotations', customer, {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Jane Customer', email: 'customer@example.com',
    phoneNumber: '0123', eventDate: '2027-09-01', eventTime: '12:00', location: 'Ipoh', numberOfGuests: 30
  })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 500 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  order = (await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
  assert.ok(order?._id, 'order created');
});

test('cannot review an order that is not completed', async () => {
  const r = await call('POST', '/reviews', customer, { orderId: order._id, rating: 5 });
  assert.equal(r.status, 400);
  assert.equal(r.data.message, 'Only completed orders can be reviewed');
});

test('rating and comment are validated', async () => {
  await readyToComplete(order._id);
  const done = await call('PUT', `/orders/${order._id}/status`, caterer.token, { status: 'completed' });
  assert.equal(done.status, 200);
  for (const rating of [0, 6, 4.5, 'five', undefined]) {
    const r = await call('POST', '/reviews', customer, { orderId: order._id, rating });
    assert.equal(r.status, 400, `rating ${rating}`);
  }
  const long = await call('POST', '/reviews', customer, { orderId: order._id, rating: 4, comment: 'x'.repeat(1001) });
  assert.equal(long.status, 400);
  const badId = await call('POST', '/reviews', customer, { orderId: 'nope', rating: 4 });
  assert.equal(badId.status, 400);
});

test('only the order\'s customer can review it', async () => {
  const id = uniq();
  await call('POST', '/auth/register', null, { username: `c${id}`, email: `c${id}@test.local`, password: 'secret123' });
  const other = await login(`c${id}@test.local`, 'secret123');
  const r = await call('POST', '/reviews', other, { orderId: order._id, rating: 5 });
  assert.equal(r.status, 403);
  const anon = await call('POST', '/reviews', null, { orderId: order._id, rating: 5 });
  assert.equal(anon.status, 401);
});

test('valid review is stored as plain text, once', async () => {
  const comment = '<script>x</script> Sedap!';
  const r = await call('POST', '/reviews', customer, { orderId: order._id, rating: 5, comment });
  assert.equal(r.status, 201, r.data?.message);
  assert.equal(r.data.review.comment, comment);
  assert.equal(r.data.review.rating, 5);
  const again = await call('POST', '/reviews', customer, { orderId: order._id, rating: 4 });
  assert.equal(again.status, 409);
});

test('public review list and caterer rating', async () => {
  const { status, data } = await call('GET', `/caterers/${caterer.id}/reviews`);
  assert.equal(status, 200);
  assert.equal(data.total, 1);
  assert.equal(data.page, 1);
  assert.equal(data.totalPages, 1);
  const [review] = data.reviews;
  assert.equal(review.rating, 5);
  assert.equal(review.customerName, 'Jane C.');
  assert.ok(!('userId' in review) && !('email' in review));

  const bad = await call('GET', `/caterers/${caterer.id}/reviews?page=abc`);
  assert.equal(bad.data.page, 1);

  const profile = (await call('GET', `/caterers/${caterer.id}`)).data;
  assert.equal(profile.reviewCount, 1);
  assert.equal(profile.rating, 5);
});

test('customer can list their own reviews', async () => {
  const { status, data } = await call('GET', '/reviews/mine', customer);
  assert.equal(status, 200);
  assert.ok(data.some(r => String(r.orderId) === String(order._id)));
});

test('my orders name the caterer without exposing their email', async () => {
  const { status, data } = await call('GET', '/orders/my-orders', customer);
  assert.equal(status, 200);
  const mine = data.find(o => String(o._id) === String(order._id));
  assert.match(mine.providerId?.businessName || '', /^Test Biz /);
  assert.equal(mine.providerId.email, undefined);
});
