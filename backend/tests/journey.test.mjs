import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, upload, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData, readyToComplete } from './helpers.mjs';

after(cleanupTestData);

// One booking from start to finish, through the same API calls the pages make, checking what
// each side sees at every step.
test('a customer finds a caterer, books, pays by transfer and reviews; the caterer runs the order', async () => {
  const admin = await login(...ACCOUNTS.admin);
  const caterer = await createProvider(admin, { businessName: 'Journey Kitchen' });
  const customer = await createCustomer({ fullName: 'Nadia' });
  const pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Journey Feast', price: 30, minPax: 20, maxPax: 300 })).data.package;
  const inbox = async (token, refId) => (await call('GET', '/notifications', token)).data.notifications.filter(n => String(n.refId) === String(refId));
  const eventDate = '2027-12-04';

  // 1. Search: the caterer is free that day and its package is listed
  const found = (await call('GET', `/caterers?date=${eventDate}`)).data.find(c => c._id === caterer.id);
  assert.equal(found.availableOnDate, true);
  const profile = (await call('GET', `/caterers/${caterer.id}`)).data;
  assert.ok(profile.packages.some(p => p._id === pkg._id));

  // 2. Request a quote
  const requested = await call('POST', '/quotations', customer.token, {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Nadia', email: 'nadia@test.local', phoneNumber: '0123',
    eventDate, eventTime: '12:30', location: 'Dewan Shah Alam', numberOfGuests: 50, selectedFoods: ['Nasi Lemak', 'Rendang']
  });
  assert.equal(requested.status, 201, requested.data?.message);
  const quotation = requested.data.quotation;
  assert.ok((await inbox(caterer.token, quotation._id)).length, 'caterer told about the request');

  // 3. The caterer prices it; the customer sees it valid for a week and accepts
  assert.equal((await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 1500 })).status, 200);
  const mine = (await call('GET', '/quotations/my-quotations', customer.token)).data.find(q => q._id === quotation._id);
  assert.equal(mine.status, 'quoted');
  assert.ok(new Date(mine.validUntil) > new Date());
  const accepted = await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  assert.equal(accepted.status, 200, accepted.data?.message);
  assert.ok(accepted.data.quotation.acceptedAt, 'time to pay starts');

  // 4. Pay by bank transfer and attach the slip
  const placed = await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' });
  assert.equal(placed.status, 201, placed.data?.message);
  const order = placed.data.order;
  assert.equal(order.totalAmount, 1500 * 1.05 + 50, 'quote + 5% service fee + RM 50 delivery');
  assert.equal(order.paymentStatus, 'pending_verification');
  const slip = await upload(`/orders/${order._id}/transfer-slip`, customer.token, 'slip', { name: 'slip.jpg', type: 'image/jpeg', content: 'jpeg' });
  assert.equal(slip.status, 200, slip.data?.message);

  // 5. The caterer sees the slip, verifies the money, confirms and prepares
  const forCaterer = (await call('GET', '/orders', caterer.token)).data;
  const listed = (Array.isArray(forCaterer) ? forCaterer : forCaterer.orders).find(o => o._id === order._id);
  assert.ok(listed.transferSlip?.url);
  assert.equal((await fetch(API + listed.transferSlip.url)).status, 200);
  for (const [path, body] of [['payment', { paymentStatus: 'paid' }], ['status', { status: 'confirmed' }], ['status', { status: 'preparing' }]]) {
    const r = await call('PUT', `/orders/${order._id}/${path}`, caterer.token, body);
    assert.equal(r.status, 200, r.data?.message);
  }
  // The day now counts as booked, and completing has to wait for the event
  const early = await call('PUT', `/orders/${order._id}/status`, caterer.token, { status: 'completed' });
  assert.equal(early.status, 400);
  assert.match(early.data.message, /event day/);

  // 6. After the event the caterer completes it, and the customer reviews it
  await readyToComplete(order._id);
  assert.equal((await call('PUT', `/orders/${order._id}/status`, caterer.token, { status: 'completed' })).status, 200);
  const review = await call('POST', '/reviews', customer.token, { orderId: order._id, rating: 5, comment: 'Lovely rendang, on time.' });
  assert.equal(review.status, 201, review.data?.message);

  const after = (await call('GET', `/caterers/${caterer.id}`)).data;
  assert.equal(after.rating, 5);
  assert.equal(after.reviewCount, 1);

  // The customer was kept informed along the way
  const told = (await inbox(customer.token, order._id)).map(n => n.type);
  assert.ok(told.length >= 3, `customer notifications: ${told.join(', ')}`);
});
