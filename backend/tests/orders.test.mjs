import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData, withDb } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, caterer, pkg;

const QUOTE = {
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
const setStatus = (order, status) => call('PUT', `/orders/${order._id}/status`, caterer.token, { status });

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
  await setStatus(order, 'completed');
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
