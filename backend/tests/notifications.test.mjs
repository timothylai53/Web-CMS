import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData, readyToComplete } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, caterer, pkg;

const inbox = async (token) => (await call('GET', '/notifications', token)).data;
// The newest notification about one quote or order
const latestAbout = async (token, refId) => (await inbox(token)).notifications.find(n => n.refId === String(refId));

const requestQuote = async () => (await call('POST', '/quotations', customer.token, {
  providerId: caterer.id, packageId: pkg._id, customerName: 'Nora Test', email: customer.email,
  phoneNumber: '0123', eventDate: '2027-07-10', eventTime: '12:00', location: 'Ipoh', numberOfGuests: 50
})).data.quotation;

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await createCustomer({ fullName: 'Nora Test' });
  caterer = await createProvider(admin, { businessName: 'Bell Kitchen' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Bell pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

test('signed-out visitors have no notifications', async () => {
  assert.equal((await call('GET', '/notifications')).status, 401);
});

test('each step of a booking notifies the other side', async () => {
  const quotation = await requestQuote();
  let n = await latestAbout(caterer.token, quotation._id);
  assert.equal(n.type, 'quote-requested');
  assert.equal(n.title, 'New quote request');
  assert.match(n.body, /Nora Test · 50 guests on 10 Jul 2027/);
  assert.equal(n.link, '/provider/quotations');
  assert.equal(n.read, false);

  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 1000 });
  n = await latestAbout(customer.token, quotation._id);
  assert.equal(n.type, 'quote-ready');
  assert.equal(n.title, 'Your quote from Bell Kitchen is ready');
  assert.match(n.body, /RM 1,000\.00/);
  assert.equal(n.link, '/quotations');

  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quotedEdited', quotedAmount: 900 });
  assert.equal((await latestAbout(customer.token, quotation._id)).title, 'Bell Kitchen updated your quote');

  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  n = await latestAbout(caterer.token, quotation._id);
  assert.equal(n.type, 'quote-accepted');
  assert.match(n.title, /Nora Test accepted your quote/);

  const order = (await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
  n = await latestAbout(caterer.token, order._id);
  assert.equal(n.type, 'order-placed');
  assert.equal(n.title, `New order ${order.orderNumber}`);
  assert.match(n.body, /Check the bank transfer/);
  assert.equal(n.link, '/provider/orders');

  await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'paid' });
  n = await latestAbout(customer.token, order._id);
  assert.equal(n.type, 'payment-received');
  assert.equal(n.title, `Payment received for ${order.orderNumber}`);
  assert.equal(n.link, '/orders');

  await call('PUT', `/orders/${order._id}/status`, caterer.token, { status: 'confirmed' });
  assert.equal((await latestAbout(customer.token, order._id)).title, 'Bell Kitchen confirmed your order');

  await readyToComplete(order._id);
  await call('PUT', `/orders/${order._id}/status`, caterer.token, { status: 'completed' });
  n = await latestAbout(customer.token, order._id);
  assert.equal(n.title, 'Your event with Bell Kitchen is complete');
  assert.match(n.body, /leave a review/);

  await call('POST', '/reviews', customer.token, { orderId: order._id, rating: 4, comment: 'Lovely' });
  n = await latestAbout(caterer.token, order._id);
  assert.equal(n.type, 'review');
  assert.equal(n.title, 'New 4-star review from Nora T.');
  assert.equal(n.link, '/provider/reviews');
});

test('declining a quote notifies the caterer', async () => {
  const quotation = await requestQuote();
  await call('PUT', `/quotations/${quotation._id}/reject`, customer.token);
  const n = await latestAbout(caterer.token, quotation._id);
  assert.equal(n.type, 'quote-declined');
  assert.match(n.title, /Nora Test declined/);
});

test('a customer cancelling their order notifies the caterer', async () => {
  const quotation = await requestQuote();
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 800 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  const order = (await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
  await call('PUT', `/orders/${order._id}/cancel`, customer.token);
  const n = await latestAbout(caterer.token, order._id);
  assert.equal(n.type, 'order-cancelled');
  assert.equal(n.title, `Nora Test cancelled order ${order.orderNumber}`);
});

test('saving a quote without changing its price or status notifies nobody', async () => {
  const quotation = await requestQuote();
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 500 });
  const before = (await inbox(customer.token)).notifications.length;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { adminNotes: 'Typo fixed' });
  assert.equal((await inbox(customer.token)).notifications.length, before);
});

test('notifications are newest first, with an unread count', async () => {
  const { notifications, unreadCount } = await inbox(caterer.token);
  assert.ok(notifications.length >= 5);
  const times = notifications.map(n => new Date(n.createdAt).getTime());
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  assert.equal(unreadCount, notifications.filter(n => !n.read).length);
});

test('a notification can be marked read, but only by its owner', async () => {
  const [first] = (await inbox(caterer.token)).notifications;
  const { unreadCount } = await inbox(caterer.token);

  assert.equal((await call('PUT', `/notifications/${first._id}/read`, customer.token)).status, 404);
  const r = await call('PUT', `/notifications/${first._id}/read`, caterer.token);
  assert.equal(r.status, 200);
  assert.equal(r.data.unreadCount, unreadCount - 1);
  assert.equal((await inbox(caterer.token)).notifications[0].read, true);
});

test('all notifications can be marked read at once', async () => {
  const r = await call('PUT', '/notifications/read-all', caterer.token);
  assert.equal(r.status, 200);
  assert.equal(r.data.unreadCount, 0);
  assert.equal((await inbox(caterer.token)).unreadCount, 0);
});
