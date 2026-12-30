import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, caterer, otherCaterer, pkg;

const placeOrder = async () => {
  const quotation = (await call('POST', '/quotations', customer, {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Jane Customer', email: 'customer@example.com',
    phoneNumber: '0123', eventDate: '2027-08-14', eventTime: '18:30', location: 'Dewan Merdeka, Ipoh', numberOfGuests: 120
  })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 3000 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  const r = await call('POST', '/orders', customer, {
    quotationId: quotation._id, paymentMethod: 'manual_transfer', specialRequests: 'Vegetarian table for 10'
  });
  assert.equal(r.status, 201, r.data?.message);
  return r.data.order;
};
const fromOrder = (token, orderId) => call('POST', '/inventory/pack-lists/from-order', token, { orderId });

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
  caterer = await createProvider(admin);
  otherCaterer = await createProvider(admin);
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Wedding Feast', price: 25, minPax: 10, maxPax: 500 })).data.package;
});

test('a pack list made from an order starts as a draft with the event filled in', async () => {
  const order = await placeOrder();
  const r = await fromOrder(caterer.token, order._id);
  assert.equal(r.status, 201, r.data?.message);
  const list = r.data;
  assert.equal(list.status, 'draft');
  assert.equal(list.eventName, 'Jane Customer · Wedding Feast');
  assert.equal(list.eventDate.slice(0, 10), '2027-08-14');
  assert.equal(list.eventLocation, 'Dewan Merdeka, Ipoh');
  assert.equal(list.guestCount, 120);
  assert.equal(list.specialInstructions, 'Vegetarian table for 10');
  assert.equal(String(list.orderId), String(order._id));
  // 18:30 in Malaysia
  assert.equal(list.eventStartTime, '2027-08-14T10:30:00.000Z');
  assert.deepEqual(list.equipment, []);

  const lists = (await call('GET', '/inventory/pack-lists', caterer.token)).data;
  assert.equal(lists.find(l => l._id === list._id).orderId.orderNumber, order.orderNumber);
});

test('an order gets one pack list; asking again points to the existing one', async () => {
  const order = await placeOrder();
  const first = (await fromOrder(caterer.token, order._id)).data;
  const again = await fromOrder(caterer.token, order._id);
  assert.equal(again.status, 409);
  assert.equal(again.data.packListId, first._id);
});

test('a caterer cannot make a pack list from another caterer\'s order', async () => {
  const order = await placeOrder();
  assert.equal((await fromOrder(otherCaterer.token, order._id)).status, 404);
});

test('a cancelled order gets no pack list', async () => {
  const order = await placeOrder();
  await call('PUT', `/orders/${order._id}/cancel`, customer);
  const r = await fromOrder(caterer.token, order._id);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /cancelled/);
});

test('a pack list cannot be linked to an order by hand', async () => {
  const order = await placeOrder();
  const chairs = (await call('POST', '/inventory/items', otherCaterer.token, {
    itemType: 'equipment', itemName: 'Chairs', category: 'Other Equipment', totalQuantity: 50
  })).data;
  const r = await call('POST', '/inventory/pack-lists', otherCaterer.token, {
    eventName: 'Sneaky', eventDate: '2027-08-14', eventLocation: 'Ipoh', guestCount: 10, orderId: order._id,
    equipment: [{ equipmentId: chairs._id, quantity: 10 }]
  });
  assert.equal(r.status, 201, r.data?.message);
  assert.equal(r.data.orderId, undefined);
});

test('a bad order id is refused', async () => {
  assert.equal((await fromOrder(caterer.token, 'nope')).status, 400);
});

test('a pack list with no equipment yet cannot be checked out', async () => {
  const order = await placeOrder();
  const list = (await fromOrder(caterer.token, order._id)).data;
  const r = await call('POST', `/inventory/pack-lists/${list._id}/check-out`, caterer.token, { checkedOutBy: { name: 'Ali' } });
  assert.equal(r.status, 400);
  assert.match(r.data.message, /Add equipment to this pack list before checking it out/);
});
