import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, cleanupTestData, withDb } from './helpers.mjs';
import { deriveArea } from '../utils/area.js';
import { dayKey, addDays } from '../utils/availability.js';

after(cleanupTestData);

const PRIVATE_KEYS = ['email', 'phone', 'bankAccount', 'bankName', 'password', 'businessRegistration', 'foodLicense', 'bankStatement', 'halalCertificate', 'resetPasswordTokenHash'];

let admin;
before(async () => {
  admin = await login(...ACCOUNTS.admin);
});

test('deriveArea keeps the last two address parts', () => {
  assert.equal(deriveArea('12 Jalan Mawar, Seksyen 7, Shah Alam, Selangor'), 'Shah Alam, Selangor');
  assert.equal(deriveArea('Kuala Lumpur'), 'Kuala Lumpur');
  assert.equal(deriveArea(''), '');
  assert.equal(deriveArea(' , Ipoh ,  Perak '), 'Ipoh, Perak');
  assert.equal(deriveArea(undefined), '');
});

test('caterer list hides private fields', async () => {
  const { status, data } = await call('GET', '/caterers');
  assert.equal(status, 200);
  assert.ok(Array.isArray(data) && data.length >= 1);
  for (const caterer of data) {
    for (const key of PRIVATE_KEYS) assert.ok(!(key in caterer), `leaked ${key}`);
    assert.equal(typeof caterer.businessName, 'string');
    assert.equal(typeof caterer.area, 'string');
    assert.equal(typeof caterer.packageCount, 'number');
  }
});

test('unapproved caterer is hidden from list and profile', async () => {
  const pending = await createProvider(admin, { approve: false });
  const list = (await call('GET', '/caterers')).data;
  assert.ok(!list.some(c => c._id === pending.id));
  const profile = await call('GET', `/caterers/${pending.id}`);
  assert.equal(profile.status, 404);
});

test('caterer without packages or reviews has null price and rating', async () => {
  const fresh = await createProvider(admin);
  const item = (await call('GET', '/caterers')).data.find(c => c._id === fresh.id);
  assert.ok(item, 'approved caterer appears in list');
  assert.equal(item.packageCount, 0);
  assert.equal(item.minPricePerPax, null);
  assert.equal(item.rating, null);
  assert.equal(item.reviewCount, 0);
  assert.deepEqual(item.paxRange, { min: null, max: null });
  assert.equal(item.area, 'Ipoh, Perak');
});

test('caterer profile includes packages, gallery and pricing', async () => {
  const caterer = await createProvider(admin);
  const perPax = await call('POST', '/menu/packages', caterer.token, { name: 'Per pax', price: 25, minPax: 50, maxPax: 300 });
  assert.equal(perPax.status, 201, perPax.data?.message);
  await call('POST', '/menu/packages', caterer.token, { name: 'Lump', price: 1800, minPax: 100, maxPax: 150, isLumpSumPackage: true });

  const withPackages = (await call('GET', '/caterers')).data.find(c => c._id === caterer.id);
  assert.equal(withPackages.packageCount, 2);
  assert.equal(withPackages.minPricePerPax, 18); // 1800 / 100 beats 25
  assert.deepEqual(withPackages.paxRange, { min: 50, max: 300 });

  const { status, data } = await call('GET', `/caterers/${caterer.id}`);
  assert.equal(status, 200);
  assert.ok(Array.isArray(data.packages) && data.packages.length >= 1);
  assert.ok(Array.isArray(data.gallery));
  assert.equal(typeof data.aboutUs, 'string');
  for (const key of PRIVATE_KEYS) assert.ok(!(key in data), `leaked ${key}`);
  assert.equal(typeof withPackages.minPricePerPax, 'number');
});

test('stats are non-negative integers', async () => {
  const { status, data } = await call('GET', '/caterers/stats');
  assert.equal(status, 200);
  for (const key of ['caterers', 'packages', 'completedOrders', 'reviews']) {
    assert.ok(Number.isInteger(data[key]) && data[key] >= 0, `${key} = ${data[key]}`);
  }
  assert.ok(data.caterers >= 1);
});

test('bad caterer id returns 400', async () => {
  const { status } = await call('GET', '/caterers/not-an-id');
  assert.equal(status, 400);
});

test('searching with a date marks who is free that day, without showing their calendar settings', async () => {
  const caterer = await createProvider(admin, { businessName: 'Date Search Kitchen' });
  await call('PUT', '/provider/availability', caterer.token, { blockedDates: ['2027-11-13'] });
  await withDb(async () => {
    const { default: User } = await import('../models/User.js');
    await User.updateOne({ _id: caterer.id }, { leadTimeDays: 3 });
  });
  const find = async date => (await call('GET', `/caterers${date ? `?date=${date}` : ''}`)).data.find(c => c._id === caterer.id);

  const closed = await find('2027-11-13');
  assert.equal(closed.availableOnDate, false);
  for (const key of ['blockedDates', 'leadTimeDays', 'maxEventsPerDay']) assert.ok(!(key in closed), `leaked ${key}`);
  assert.equal((await find('2027-11-14')).availableOnDate, true);
  assert.equal((await find(addDays(dayKey(new Date()), 1))).availableOnDate, false, 'not enough notice');
  assert.equal((await find('')).availableOnDate, undefined);
  assert.equal((await find('not-a-date')).availableOnDate, undefined);
});
