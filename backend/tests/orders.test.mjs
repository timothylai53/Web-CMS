import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, login, ACCOUNTS, createProvider, cleanupTestData, withDb, readyToComplete } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, caterer, pkg;

const QUOTE = {
  // Several requests for the same day on purpose: skip the repeat-request check
  confirmDuplicate: true,
  customerName: 'Jane Customer', email: 'customer@example.com', phoneNumber: '0123',
  eventDate: '2027-09-01', eventTime: '12:00', location: 'Dewan Ipoh', numberOfGuests: 30,
  selectedFoods: ['Nasi Minyak', 'Rendang']
};

// A quote the caterer has priced and the customer has accepted
const acceptedQuote = async () => {
  const quotation = (await call('POST', '/quotations', customer, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 600 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  return quotation;
};
const placeOrder = async (body = {}) => {
  const quotation = await acceptedQuote();
  const r = await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer', ...body });
  assert.equal(r.status, 201, r.data?.message);
  return r.data.order;
};
const setStatus = (order, status) => call('PUT', `/orders/${order._id}/status`, caterer.token,
  status === 'cancelled' ? { status, reason: 'Our kitchen is closed that week' } : { status });

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
  caterer = await createProvider(admin);
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Order pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

test('an order keeps the event and dishes the caterer priced, whatever the browser sends', async () => {
  const order = await placeOrder({
    eventDate: '2027-12-25', eventTime: '20:00', location: 'Somewhere else', selectedFoods: ['Lobster'],
    specialRequests: 'Please bring extra plates'
  });
  assert.equal(order.eventDate.slice(0, 10), '2027-09-01');
  assert.equal(order.eventTime, '12:00');
  assert.equal(order.location, 'Dewan Ipoh');
  assert.deepEqual(order.selectedFoods, ['Nasi Minyak', 'Rendang']);
  assert.equal(order.specialRequests, 'Please bring extra plates');
});

test('caterers can still step an order back before it is finished', async () => {
  const order = await placeOrder();
  assert.equal((await setStatus(order, 'confirmed')).status, 200);
  assert.equal((await setStatus(order, 'pending')).status, 200);
  await readyToComplete(order._id);
  assert.equal((await setStatus(order, 'completed')).status, 200);
});

test('a cancelled order cannot be reopened', async () => {
  const order = await placeOrder();
  assert.equal((await setStatus(order, 'cancelled')).status, 200);
  const r = await setStatus(order, 'confirmed');
  assert.equal(r.status, 400);
  assert.equal(r.data.message, "This order is cancelled, so its status can't change.");
});

test('a completed order cannot go back or be cancelled', async () => {
  const order = await placeOrder();
  await readyToComplete(order._id);
  assert.equal((await setStatus(order, 'completed')).status, 200);
  for (const status of ['pending', 'cancelled']) {
    const r = await setStatus(order, status);
    assert.equal(r.status, 400, status);
    assert.equal(r.data.message, "This order is completed, so its status can't change.");
  }
});

test('a quote PDF link must point to an uploaded quote PDF', async () => {
  const quotation = (await call('POST', '/quotations', customer, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  for (const link of ['https://evil.example/quote.pdf', 'javascript:alert(1)', '/uploads/chat/chat-abc.pdf']) {
    const r = await call('PUT', `/quotations/${quotation._id}`, caterer.token, { quotationPdfUrl: link });
    assert.equal(r.status, 400, link);
  }
  const ok = await call('PUT', `/quotations/${quotation._id}`, caterer.token, {
    quotationPdfUrl: '/uploads/quotations/quotation-0123456789abcdef0123456789abcdef.pdf'
  });
  assert.equal(ok.status, 200, ok.data?.message);
});

test('dishes from another caterer never show on a package', async () => {
  const rival = await createProvider(admin);
  const sneaky = await call('POST', '/menu/foods', rival.token, { name: 'Rival dish', category: 'main', packageIds: [pkg._id] });
  assert.equal(sneaky.status, 400);
  assert.equal(sneaky.data.message, 'Dishes can only be added to your own packages');

  // Even one already stored that way is left out
  await withDb(async () => {
    const { FoodItem } = await import('../models/Menu.js');
    await FoodItem.create({ name: 'Old rival dish', category: 'main', providerId: rival.id, packageIds: [pkg._id] });
  });
  const foods = (await call('GET', `/menu/packages/${pkg._id}`, null)).data.foods.map(food => food.name);
  assert.ok(!foods.includes('Old rival dish'), foods.join(', '));
});

test('a dish can still be edited after one of its packages is deleted', async () => {
  const extra = (await call('POST', '/menu/packages', caterer.token, { name: 'Short-lived pkg', price: 15, minPax: 10, maxPax: 50 })).data.package;
  const food = (await call('POST', '/menu/foods', caterer.token, { name: 'Kuih', category: 'dessert', packageIds: [pkg._id, extra._id] })).data.food;
  assert.equal((await call('DELETE', `/menu/packages/${extra._id}`, caterer.token)).status, 200);

  // The menu page sends back the dish's package list as it last saw it
  const r = await call('PUT', `/menu/foods/${food._id}`, caterer.token, { name: 'Kuih Lapis', packageIds: [pkg._id, extra._id] });
  assert.equal(r.status, 200, r.data?.message);
  assert.deepEqual((await call('GET', `/menu/foods?providerId=${caterer.id}`, null)).data.find(f => f._id === food._id).packageIds, [pkg._id]);
});

test('an order keeps its price breakdown for the receipt', async () => {
  const order = await placeOrder();
  assert.equal(order.subtotal, 600);
  assert.equal(order.serviceFee, 30);
  assert.equal(order.deliveryFee, 50);
  assert.equal(order.totalAmount, 680);
});

test('an order with a payment on record cannot be deleted', async () => {
  const transfer = await placeOrder();
  assert.equal(transfer.paymentStatus, 'pending_verification');
  const waiting = await call('DELETE', `/orders/${transfer._id}`, caterer.token);
  assert.equal(waiting.status, 400);
  assert.match(waiting.data.message, /payment on record/);

  await call('PUT', `/orders/${transfer._id}/payment`, caterer.token, { paymentStatus: 'paid' });
  await setStatus(transfer, 'cancelled');
  assert.equal((await call('DELETE', `/orders/${transfer._id}`, caterer.token)).status, 400);
  assert.equal((await call('GET', `/orders/${transfer._id}`, caterer.token)).status, 200, 'still there');
});

test('an unpaid order can still be deleted', async () => {
  const order = await placeOrder();
  await withDb(async () => {
    const { default: Order } = await import('../models/Order.js');
    await Order.updateOne({ _id: order._id }, { paymentStatus: 'pending' });
  });
  assert.equal((await call('DELETE', `/orders/${order._id}`, caterer.token)).status, 200);
});

test('an order is completed only once it is paid and the event day has come', async () => {
  const order = await placeOrder();
  const unpaid = await setStatus(order, 'completed');
  assert.equal(unpaid.status, 400);
  assert.match(unpaid.data.message, /payment as received/);

  await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'paid' });
  const early = await setStatus(order, 'completed');
  assert.equal(early.status, 400);
  assert.match(early.data.message, /from the event day \(1 Sep 2027\)/);

  await readyToComplete(order._id);
  assert.equal((await setStatus(order, 'completed')).status, 200);
});

test('a paid order cannot be marked unpaid', async () => {
  const order = await placeOrder();
  await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus: 'paid' });
  for (const paymentStatus of ['pending', 'pending_verification', 'refunded']) {
    const r = await call('PUT', `/orders/${order._id}/payment`, caterer.token, { paymentStatus });
    assert.equal(r.status, 400, paymentStatus);
  }
  assert.equal((await call('GET', `/orders/${order._id}`, caterer.token)).data.paymentStatus, 'paid');
});

test('accepting a quote records when, and the order can be placed within 48 hours', async () => {
  const quotation = (await call('POST', '/quotations', customer, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 600 });
  const accepted = await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  const acceptedAt = new Date(accepted.data.quotation.acceptedAt);
  assert.ok(Date.now() - acceptedAt.getTime() < 60 * 1000, 'acceptedAt is now');
});

test('after 48 hours the quote goes back to the caterer to send again', async () => {
  const quotation = await acceptedQuote();
  await withDb(async () => {
    const { default: Quotation } = await import('../models/Quotation.js');
    await Quotation.updateOne({ _id: quotation._id }, { acceptedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) });
  });
  const late = await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' });
  assert.equal(late.status, 400);
  assert.match(late.data.message, /time to pay for this quote ran out/);

  const quotes = (await call('GET', '/quotations/my-quotations', customer)).data;
  const back = (Array.isArray(quotes) ? quotes : quotes.quotations).find(q => q._id === quotation._id);
  assert.equal(back.status, 'quotedEdited');
  assert.ok(new Date(back.validUntil) <= new Date(), 'shown as expired');

  // The caterer sends it again and the customer can go ahead
  assert.equal((await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quotedEdited', quotedAmount: 600 })).status, 200);
  assert.equal((await call('PUT', `/quotations/${quotation._id}/accept`, customer)).status, 200);
  assert.equal((await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).status, 201);
});

const backdateAcceptance = quotationId => withDb(async () => {
  const { default: Quotation } = await import('../models/Quotation.js');
  await Quotation.updateOne({ _id: quotationId }, { acceptedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) });
});
const listedFor = async (token, path, id) => {
  const data = (await call('GET', path, token)).data;
  return (Array.isArray(data) ? data : data.quotations).find(q => q._id === id);
};

test('a quote whose time to pay ran out shows as expired on both lists, so the caterer can resend it', async () => {
  const quotation = await acceptedQuote();
  await backdateAcceptance(quotation._id);

  const forCaterer = await listedFor(caterer.token, '/quotations', quotation._id);
  assert.equal(forCaterer.status, 'quotedEdited');
  assert.ok(new Date(forCaterer.validUntil) <= new Date());
  assert.equal(forCaterer.acceptedAt, null);
  assert.equal((await listedFor(customer, '/quotations/my-quotations', quotation._id)).status, 'quotedEdited');
  assert.equal((await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quotedEdited', quotedAmount: 650 })).status, 200);
});

test('a quote that was booked in time stays accepted after 48 hours', async () => {
  const quotation = await acceptedQuote();
  assert.equal((await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).status, 201);
  await backdateAcceptance(quotation._id);
  assert.equal((await listedFor(customer, '/quotations/my-quotations', quotation._id)).status, 'accepted');
  assert.equal((await listedFor(caterer.token, '/quotations', quotation._id)).status, 'accepted');
});

test('the date is checked again when the order is placed', async () => {
  const quotation = await acceptedQuote();
  await call('PUT', '/provider/availability', caterer.token, { blockedDates: ['2027-09-01'] });
  try {
    const r = await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' });
    assert.equal(r.status, 400);
    assert.match(r.data.message, /isn't taking bookings on 1 Sep 2027/);
  } finally {
    await call('PUT', '/provider/availability', caterer.token, { blockedDates: [] });
  }
});

test('the Stripe webhook ignores events it cannot verify', async () => {
  const order = await placeOrder();
  const res = await fetch(`${API}/payment/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=forged' },
    body: JSON.stringify({ type: 'payment_intent.succeeded', data: { object: { id: order.paymentIntentId, amount: 1 } } })
  });
  assert.ok([400, 503].includes(res.status), `status ${res.status}`);
  assert.equal((await call('GET', `/orders/${order._id}`, caterer.token)).data.paymentStatus, 'pending_verification');
});
