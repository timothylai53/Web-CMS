import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let admin, caterer, customer, pkg;

const QUOTE = {
  customerName: 'Mei Ling', email: 'mei@test.local', phoneNumber: '0123',
  eventDate: '2027-10-02', eventTime: '19:00', location: 'Dewan Seremban', numberOfGuests: 40,
  selectedFoods: ['Nasi Lemak']
};

const placeOrder = async () => {
  const quotation = (await call('POST', '/quotations', customer.token, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 800 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  const r = await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' });
  assert.equal(r.status, 201, r.data?.message);
  return r.data.order;
};
const paid = order => call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'paid' });
const setStatus = (order, body) => call('PUT', `/orders/${order._id}/status`, caterer.token, body);
const latestFor = async (token, refId) =>
  (await call('GET', '/notifications', token)).data.notifications.find(n => String(n.refId) === String(refId));

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Seri Kitchen' });
  customer = await createCustomer({ fullName: 'Mei Ling' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Cancel pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

test('a caterer has to tell the customer why they cancel', async () => {
  const order = await placeOrder();
  for (const reason of [undefined, '', '   ']) {
    const r = await setStatus(order, { status: 'cancelled', reason });
    assert.equal(r.status, 400);
    assert.match(r.data.message, /why you're cancelling/);
  }

  const r = await setStatus(order, { status: 'cancelled', reason: 'Our van broke down that weekend' });
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.order.cancellationReason, 'Our van broke down that weekend');
  assert.equal(r.data.order.cancelledBy, 'caterer');
  assert.ok(r.data.order.cancelledAt);

  const n = await latestFor(customer.token, order._id);
  assert.equal(n.title, 'Seri Kitchen cancelled your order');
  assert.match(n.body, /Our van broke down that weekend/);
});

test('cancelling a paid order makes the refund due, and sending it finishes the order', async () => {
  const order = await placeOrder();
  await paid(order);
  const cancelled = await setStatus(order, { status: 'cancelled', reason: 'Double-booked, sorry' });
  assert.equal(cancelled.data.order.paymentStatus, 'refund_pending');
  assert.match((await latestFor(customer.token, order._id)).body, /refund of RM 890\.00/);

  // Not through the general payment menu
  assert.equal((await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'refunded' })).status, 400);

  const refund = await call('PUT', `/orders/${order._id}/refund`, caterer.token);
  assert.equal(refund.status, 200, refund.data?.message);
  assert.equal(refund.data.order.paymentStatus, 'refunded');
  assert.ok(refund.data.order.refundedAt);
  const n = await latestFor(customer.token, order._id);
  assert.equal(n.title, `Refund sent for ${order.orderNumber}`);

  assert.equal((await call('PUT', `/orders/${order._id}/refund`, caterer.token)).status, 400, 'only once');
});

test('only a refund that is due can be sent', async () => {
  const order = await placeOrder();
  await paid(order);
  const r = await call('PUT', `/orders/${order._id}/refund`, caterer.token);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /no refund due/);
});

test('a customer cancels a pending order straight away; the caterer then settles the transfer', async () => {
  const order = await placeOrder();
  const r = await call('PUT', `/orders/${order._id}/cancel`, customer.token, { reason: 'Event postponed' });
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.order.cancelledBy, 'customer');
  assert.equal(r.data.order.cancellationReason, 'Event postponed');

  // The transfer did arrive, so it is owed back
  const settle = await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'refund_pending' });
  assert.equal(settle.status, 200, settle.data?.message);
  assert.equal((await call('PUT', `/orders/${order._id}/refund`, caterer.token)).data.order.paymentStatus, 'refunded');
});

test('a confirmed order is cancelled by request, which the caterer accepts or declines', async () => {
  const order = await placeOrder();
  await paid(order);
  await setStatus(order, { status: 'confirmed' });

  const direct = await call('PUT', `/orders/${order._id}/cancel`, customer.token);
  assert.equal(direct.status, 400);
  assert.match(direct.data.message, /Request cancellation/);

  assert.equal((await call('PUT', `/orders/${order._id}/cancel-request`, customer.token, { reason: ' ' })).status, 400);
  const asked = await call('PUT', `/orders/${order._id}/cancel-request`, customer.token, { reason: 'Guest list halved' });
  assert.equal(asked.status, 200, asked.data?.message);
  assert.equal(asked.data.order.cancellationRequest.reason, 'Guest list halved');
  const toCaterer = await latestFor(caterer.token, order._id);
  assert.equal(toCaterer.type, 'cancel-requested');
  assert.match(toCaterer.body, /Guest list halved/);
  assert.equal((await call('PUT', `/orders/${order._id}/cancel-request`, customer.token, { reason: 'Again' })).status, 409);

  const declined = await call('PUT', `/orders/${order._id}/cancel-request/decline`, caterer.token, { message: 'Food is already bought' });
  assert.equal(declined.status, 200, declined.data?.message);
  assert.equal(declined.data.order.cancellationRequest, null);
  const toCustomer = await latestFor(customer.token, order._id);
  assert.equal(toCustomer.title, "Seri Kitchen can't cancel your order");
  assert.match(toCustomer.body, /Food is already bought/);

  // Asked again, and this time the caterer cancels it
  await call('PUT', `/orders/${order._id}/cancel-request`, customer.token, { reason: 'Venue flooded' });
  const done = await setStatus(order, { status: 'cancelled', reason: 'Cancelled at your request' });
  assert.equal(done.data.order.status, 'cancelled');
  assert.equal(done.data.order.cancellationRequest, null);
  assert.equal(done.data.order.paymentStatus, 'refund_pending');
});

test('a quote whose booking was cancelled cannot be paid again', async () => {
  const order = await placeOrder();
  await setStatus(order, { status: 'cancelled', reason: 'Kitchen closed that week' });
  const again = await call('POST', '/orders', customer.token, { quotationId: order.quotationId, paymentMethod: 'manual_transfer' });
  assert.equal(again.status, 400);
  assert.match(again.data.message, /was cancelled.*new quote/);
});

test('only the customer who placed the order can ask to cancel it', async () => {
  const order = await placeOrder();
  await setStatus(order, { status: 'confirmed' });
  const stranger = await createCustomer();
  const r = await call('PUT', `/orders/${order._id}/cancel-request`, stranger.token, { reason: 'Not mine' });
  assert.equal(r.status, 403);
});
