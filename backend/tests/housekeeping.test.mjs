import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData, withDb } from './helpers.mjs';
import { staleOrderAction, staleQuoteAction, AUTO_COMPLETE_DAYS } from '../utils/housekeeping.js';

after(cleanupTestData);

// Wednesday 15 Sep 2027, 10:00 in Malaysia
const NOW = new Date('2027-09-15T02:00:00Z');
const day = d => new Date(`2027-09-${String(d).padStart(2, '0')}T04:00:00Z`);

test('an order never confirmed by its event day is cancelled', () => {
  assert.equal(staleOrderAction({ status: 'pending', eventDate: day(14) }, NOW), 'cancel');
  assert.equal(staleOrderAction({ status: 'pending', eventDate: day(15) }, NOW), null, 'the event day itself is still open');
  assert.equal(staleOrderAction({ status: 'pending', eventDate: day(20) }, NOW), null);
});

test('after the event the caterer is reminded once to complete it', () => {
  const done = { status: 'confirmed', paymentStatus: 'paid', eventDate: day(14) };
  assert.equal(staleOrderAction(done, NOW), 'remind');
  assert.equal(staleOrderAction({ ...done, completionReminderAt: day(14) }, NOW), null);
  assert.equal(staleOrderAction({ ...done, status: 'preparing', paymentStatus: 'pending_verification' }, NOW), 'remind');
  assert.equal(staleOrderAction({ ...done, eventDate: day(15) }, NOW), null);
});

test(`a paid order is completed ${AUTO_COMPLETE_DAYS} days after the event if the caterer forgot`, () => {
  const old = { status: 'preparing', paymentStatus: 'paid', eventDate: day(15 - AUTO_COMPLETE_DAYS), completionReminderAt: day(9) };
  assert.equal(staleOrderAction(old, NOW), 'complete');
  assert.equal(staleOrderAction({ ...old, eventDate: day(16 - AUTO_COMPLETE_DAYS) }, NOW), null);
  assert.equal(staleOrderAction({ ...old, paymentStatus: 'pending_verification' }, NOW), null, 'never without the payment');
  assert.equal(staleOrderAction({ ...old, cancellationRequest: { reason: 'x' } }, NOW), null, 'not while a cancellation is asked for');
});

test('finished orders are left alone', () => {
  for (const status of ['completed', 'cancelled']) {
    assert.equal(staleOrderAction({ status, paymentStatus: 'paid', eventDate: day(1) }, NOW), null);
  }
});

test('a quote request nobody priced before the event day expires', () => {
  assert.equal(staleQuoteAction({ status: 'pending', eventDate: day(14) }, NOW), 'expire');
  assert.equal(staleQuoteAction({ status: 'reviewed', eventDate: day(14) }, NOW), 'expire');
  assert.equal(staleQuoteAction({ status: 'pending', eventDate: day(15) }, NOW), null);
  assert.equal(staleQuoteAction({ status: 'quoted', eventDate: day(14) }, NOW), null);
});

let caterer, customer, pkg;
const QUOTE = {
  // Several requests for the same day on purpose: skip the repeat-request check
  confirmDuplicate: true,
  customerName: 'Farah', email: 'farah@test.local', phoneNumber: '0123',
  eventDate: '2027-11-06', eventTime: '12:00', location: 'Dewan Bangi', numberOfGuests: 40, selectedFoods: ['Nasi Lemak']
};

before(async () => {
  const admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Tidy Kitchen' });
  customer = await createCustomer({ fullName: 'Farah' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Tidy pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

const request = async () => (await call('POST', '/quotations', customer.token, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
const placeOrder = async () => {
  const quotation = await request();
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 500 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  return (await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
};
// Moves records into the past (requests can't be made for past days) and runs the job for this caterer
const tidy = (moves) => withDb(async () => {
  const [{ default: Order }, { default: Quotation }, { runHousekeeping }] = await Promise.all([
    import('../models/Order.js'), import('../models/Quotation.js'), import('../services/housekeeping.js')
  ]);
  for (const [model, id, fields] of moves) await (model === 'order' ? Order : Quotation).updateOne({ _id: id }, fields);
  return runHousekeeping({ providerIds: [caterer.id] });
});
const daysAgo = n => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const notificationFor = async (token, refId) =>
  (await call('GET', '/notifications', token)).data.notifications.find(n => String(n.refId) === String(refId));

test('the job tidies a caterer\'s old quotes and orders, and tells both sides', async () => {
  const stale = await request();
  const unconfirmed = await placeOrder();
  const forgotten = await placeOrder();
  await call('PUT', `/orders/${forgotten._id}/status`, caterer.token, { status: 'confirmed' });
  const longAgo = await placeOrder();
  await call('PUT', `/orders/${longAgo._id}/status`, caterer.token, { status: 'confirmed' });

  const summary = await tidy([
    ['quote', stale._id, { eventDate: daysAgo(2) }],
    ['order', unconfirmed._id, { eventDate: daysAgo(2) }],
    ['order', forgotten._id, { eventDate: daysAgo(1), paymentStatus: 'paid' }],
    ['order', longAgo._id, { eventDate: daysAgo(AUTO_COMPLETE_DAYS + 1), paymentStatus: 'paid' }]
  ]);
  assert.deepEqual(summary, { quotesExpired: 1, ordersCancelled: 1, reminders: 1, ordersCompleted: 1 });

  const quotes = (await call('GET', '/quotations/my-quotations', customer.token)).data;
  assert.equal(quotes.find(q => q._id === stale._id).status, 'expired');
  const late = await call('PUT', `/quotations/${stale._id}`, caterer.token, { status: 'quoted', quotedAmount: 500 });
  assert.equal(late.status, 400, 'an expired request cannot be priced');
  const orders = (await call('GET', '/orders/my-orders', customer.token)).data;
  const byId = id => (Array.isArray(orders) ? orders : orders.orders).find(o => o._id === id);
  assert.equal(byId(unconfirmed._id).status, 'cancelled');
  assert.equal(byId(unconfirmed._id).cancelledBy, 'system');
  assert.equal(byId(forgotten._id).status, 'confirmed');
  assert.equal(byId(longAgo._id).status, 'completed');

  assert.match((await notificationFor(customer.token, unconfirmed._id)).title, /cancelled/);
  assert.match((await notificationFor(caterer.token, forgotten._id)).title, /Mark .* completed/);
  assert.match((await notificationFor(customer.token, longAgo._id)).body, /review/);
  assert.match((await notificationFor(customer.token, stale._id)).title, /expired/);

  // Running again changes nothing
  assert.deepEqual(await tidy([]), { quotesExpired: 0, ordersCancelled: 0, reminders: 0, ordersCompleted: 0 });
});
