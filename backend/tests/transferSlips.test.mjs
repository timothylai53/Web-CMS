import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, upload, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let caterer, customer, pkg;

const QUOTE = {
  customerName: 'Aisyah', email: 'aisyah@test.local', phoneNumber: '0123',
  eventDate: '2027-10-09', eventTime: '12:00', location: 'Dewan Klang', numberOfGuests: 40,
  selectedFoods: ['Nasi Lemak']
};
const SLIP = { name: 'slip.png', type: 'image/png', content: 'fake png bytes' };

const placeOrder = async (paymentMethod = 'manual_transfer') => {
  const quotation = (await call('POST', '/quotations', customer.token, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 700 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  return (await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod })).data.order;
};
const sendSlip = (order, token = customer.token, file = SLIP) => upload(`/orders/${order._id}/transfer-slip`, token, 'slip', file);

before(async () => {
  const admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Slip Kitchen' });
  customer = await createCustomer({ fullName: 'Aisyah' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Slip pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

test('a customer attaches a transfer slip, and the caterer sees it and is told', async () => {
  const order = await placeOrder();
  const r = await sendSlip(order);
  assert.equal(r.status, 200, r.data?.message);
  assert.match(r.data.order.transferSlip.url, /^\/uploads\/slips\/slip-[a-f0-9]{32}\.png\?expires=\d+&sig=/);
  assert.ok(r.data.order.transferSlip.uploadedAt);

  const file = await fetch(API + r.data.order.transferSlip.url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/png');

  const forCaterer = (await call('GET', '/orders', caterer.token)).data;
  const listed = (Array.isArray(forCaterer) ? forCaterer : forCaterer.orders).find(o => o._id === order._id);
  assert.equal(listed.transferSlip.url.split('?')[0], r.data.order.transferSlip.url.split('?')[0]);

  const n = (await call('GET', '/notifications', caterer.token)).data.notifications.find(x => String(x.refId) === order._id && x.type === 'transfer-slip');
  assert.ok(n, 'caterer notified');
  assert.equal(n.title, `Transfer slip for ${order.orderNumber}`);
});

test('sending a new slip replaces the old one, and puts a rejected transfer back to be checked', async () => {
  const order = await placeOrder();
  const first = (await sendSlip(order)).data.order.transferSlip.url;
  await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'pending' });
  const second = await sendSlip(order, customer.token, { name: 'slip.pdf', type: 'application/pdf', content: '%PDF-1.4' });
  assert.equal(second.status, 200, second.data?.message);
  assert.notEqual(second.data.order.transferSlip.url.split('?')[0], first.split('?')[0]);
  assert.equal(second.data.order.paymentStatus, 'pending_verification');
  assert.equal((await fetch(API + first)).status, 404, 'old slip removed');
});

test('only images and PDFs are taken, only from the customer, only while the transfer is unchecked', async () => {
  const order = await placeOrder();
  assert.equal((await sendSlip(order, customer.token, { name: 'slip.txt', type: 'text/plain', content: 'hi' })).status, 400);
  const stranger = await createCustomer();
  assert.equal((await sendSlip(order, stranger.token)).status, 403);
  assert.equal((await sendSlip(order, caterer.token)).status, 403);

  await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'paid' });
  const late = await sendSlip(order);
  assert.equal(late.status, 400);
  assert.match(late.data.message, /already/);
});

test('a cancelled order takes no slip', async () => {
  const order = await placeOrder();
  await call('PUT', `/orders/${order._id}/cancel`, customer.token);
  const r = await sendSlip(order);
  assert.equal(r.status, 400);
});
