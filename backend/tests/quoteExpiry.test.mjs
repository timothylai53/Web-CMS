import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData, withDb } from './helpers.mjs';
import { quoteValidUntil, QUOTE_VALID_DAYS } from '../utils/quoteExpiry.js';

after(cleanupTestData);

const DAY = 24 * 60 * 60 * 1000;

test('a quote is valid for 7 days', () => {
  const now = new Date('2027-03-01T10:00:00Z');
  assert.equal(QUOTE_VALID_DAYS, 7);
  assert.equal(quoteValidUntil(now, '2027-06-01').toISOString(), '2027-03-08T10:00:00.000Z');
});

test('a quote for an event sooner than that is valid until the event day starts', () => {
  const now = new Date('2027-03-01T10:00:00Z');
  // Midnight on 4 March in Malaysia
  assert.equal(quoteValidUntil(now, '2027-03-04').toISOString(), '2027-03-03T16:00:00.000Z');
});

let admin, customer, caterer, pkg;

const pricedQuote = async () => {
  const quotation = (await call('POST', '/quotations', customer, {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Jane Customer', email: 'customer@example.com',
    phoneNumber: '0123', eventDate: '2027-10-15', eventTime: '12:00', location: 'Ipoh', numberOfGuests: 30,
    confirmDuplicate: true // several requests for the same day on purpose
  })).data.quotation;
  const priced = await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 900 });
  return priced.data.quotation;
};
const expire = (quotation) => withDb(async () => {
  const { default: Quotation } = await import('../models/Quotation.js');
  await Quotation.updateOne({ _id: quotation._id }, { validUntil: new Date(Date.now() - 60 * 1000) });
});

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
  caterer = await createProvider(admin, { businessName: 'Expiry Kitchen' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Expiry pkg', price: 30, minPax: 10, maxPax: 200 })).data.package;
});

test('pricing a quote sets how long it is valid', async () => {
  const quotation = await pricedQuote();
  const validFor = new Date(quotation.validUntil).getTime() - Date.now();
  assert.ok(Math.abs(validFor - 7 * DAY) < 60 * 1000, `valid for ${validFor} ms`);
});

test('an expired quote cannot be accepted', async () => {
  const quotation = await pricedQuote();
  await expire(quotation);
  const r = await call('PUT', `/quotations/${quotation._id}/accept`, customer);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /This quote expired on .+\. Ask Expiry Kitchen to send you an updated one\./);
});

test('sending an updated quote makes it valid again', async () => {
  const quotation = await pricedQuote();
  await expire(quotation);
  const updated = await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quotedEdited', quotedAmount: 950 });
  assert.ok(new Date(updated.data.quotation.validUntil) > new Date());
  assert.equal((await call('PUT', `/quotations/${quotation._id}/accept`, customer)).status, 200);
});

test('changing only the notes of a sent quote keeps its expiry', async () => {
  const quotation = await pricedQuote();
  await expire(quotation);
  const r = await call('PUT', `/quotations/${quotation._id}`, caterer.token, { adminNotes: 'See you there' });
  assert.ok(new Date(r.data.quotation.validUntil) < new Date());
});

test('a quote with no expiry (from before expiry existed) can still be accepted', async () => {
  const quotation = await pricedQuote();
  await withDb(async () => {
    const { default: Quotation } = await import('../models/Quotation.js');
    await Quotation.updateOne({ _id: quotation._id }, { $unset: { validUntil: 1 } });
  });
  assert.equal((await call('PUT', `/quotations/${quotation._id}/accept`, customer)).status, 200);
});
