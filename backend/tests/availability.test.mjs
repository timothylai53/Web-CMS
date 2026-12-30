import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData } from './helpers.mjs';
import { dayKey, addDays } from '../utils/availability.js';

after(cleanupTestData);

let admin, customer, caterer, pkg;

const request = (eventDate) => call('POST', '/quotations', customer, {
  providerId: caterer.id, packageId: pkg._id, customerName: 'Jane Customer', email: 'customer@example.com',
  phoneNumber: '0123', eventDate, eventTime: '12:00', location: 'Ipoh', numberOfGuests: 30
});
const setAvailability = (body) => call('PUT', '/provider/availability', caterer.token, body);

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
  caterer = await createProvider(admin, { businessName: 'Calendar Kitchen' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Calendar pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

test('a caterer saves blocked dates and a daily limit, and reads them back', async () => {
  const saved = await setAvailability({ blockedDates: ['2027-11-20', '2027-11-13', '2027-11-20'], maxEventsPerDay: 2 });
  assert.equal(saved.status, 200, saved.data?.message);
  const read = await call('GET', '/provider/availability', caterer.token);
  assert.deepEqual(read.data.blockedDates, ['2027-11-13', '2027-11-20']);
  assert.equal(read.data.maxEventsPerDay, 2);
  assert.equal(read.data.leadTimeDays, 3);
});

test('bad availability settings are refused and change nothing', async () => {
  assert.equal((await setAvailability({ blockedDates: ['2027-02-30'] })).status, 400);
  assert.equal((await setAvailability({ maxEventsPerDay: 0 })).status, 400);
  const read = await call('GET', '/provider/availability', caterer.token);
  assert.equal(read.data.maxEventsPerDay, 2);
});

test('customers cannot change a caterer\'s availability', async () => {
  assert.equal((await call('PUT', '/provider/availability', customer, { maxEventsPerDay: 1 })).status, 403);
});

test('a request for a blocked date is refused', async () => {
  const r = await request('2027-11-13');
  assert.equal(r.status, 400);
  assert.match(r.data.message, /Calendar Kitchen isn't taking bookings on 13 Nov 2027/);
});

test('a request with less notice than the caterer needs is refused', async () => {
  const tomorrow = addDays(dayKey(new Date()), 1);
  const r = await request(tomorrow);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /needs at least 3 days' notice/);
});

test('once a day has as many orders as the limit, it shows as full and new requests are refused', async () => {
  await setAvailability({ maxEventsPerDay: 1 });
  const quotation = (await request('2027-11-05')).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 600 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  const order = await call('POST', '/orders', customer, { quotationId: quotation._id, paymentMethod: 'manual_transfer' });
  assert.equal(order.status, 201, order.data?.message);

  const r = await request('2027-11-05');
  assert.equal(r.status, 400);
  assert.match(r.data.message, /Calendar Kitchen is fully booked on 5 Nov 2027/);

  const open = await call('GET', `/caterers/${caterer.id}/availability`);
  assert.equal(open.status, 200);
  assert.deepEqual(open.data.unavailable.filter(d => d.date >= '2027-11-01' && d.date <= '2027-11-30'), [
    { date: '2027-11-05', reason: 'full' },
    { date: '2027-11-13', reason: 'blocked' },
    { date: '2027-11-20', reason: 'blocked' }
  ]);
  assert.equal(open.data.earliestDate, addDays(dayKey(new Date()), 3));
  assert.equal(open.data.maxEventsPerDay, undefined, 'the limit itself stays private');
});

test('a quote cannot be accepted once its date has been blocked', async () => {
  await setAvailability({ maxEventsPerDay: null });
  const quotation = (await request('2027-11-26')).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 600 });
  await setAvailability({ blockedDates: ['2027-11-13', '2027-11-20', '2027-11-26'] });

  const r = await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /isn't taking bookings on 26 Nov 2027/);
});

test('the public calendar of an unknown caterer is not found', async () => {
  assert.equal((await call('GET', '/caterers/000000000000000000000000/availability')).status, 404);
});
