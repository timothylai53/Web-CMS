import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { call, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData } from './helpers.mjs';
import { operationsProblem, qrProblem, brandingProblem } from '../utils/providerSettings.js';

after(cleanupTestData);

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const rules = (fields = {}) => ({
  serviceAreaType: 'radius',
  deliveryRadius: 40,
  serviceLocations: [],
  leadTimeDays: 5,
  minimumOrderValue: 800,
  operatingDays: ['Monday', 'Friday'],
  operatingHours: Object.fromEntries(DAYS.map(day => [day, { open: '09:00', close: '18:00' }])),
  ...fields
});

// --- The rules on their own ---

test('sensible order rules pass', () => {
  assert.equal(operationsProblem(rules()), null);
  assert.equal(operationsProblem(rules({ serviceAreaType: 'specific', serviceLocations: ['Perak', 'Selangor'] })), null);
  assert.equal(operationsProblem(rules({ minimumOrderValue: 0, leadTimeDays: 1 })), null);
});

test('order rules outside what the form allows are refused, with the reason', () => {
  const cases = [
    [{ deliveryRadius: 0 }, /1 to 100 km/],
    [{ deliveryRadius: 101 }, /1 to 100 km/],
    [{ deliveryRadius: 'far' }, /1 to 100 km/],
    [{ serviceAreaType: 'galaxy' }, /delivery area/i],
    [{ serviceAreaType: 'specific', serviceLocations: [] }, /at least one state/],
    [{ serviceAreaType: 'specific', serviceLocations: [{ $gt: '' }] }, /at least one state/],
    [{ leadTimeDays: 0 }, /1 to 30/],
    [{ leadTimeDays: 2.5 }, /1 to 30/],
    [{ leadTimeDays: 31 }, /1 to 30/],
    [{ minimumOrderValue: -1 }, /RM 0 or more/],
    [{ minimumOrderValue: '' }, /RM 0 or more/],
    [{ operatingDays: [] }, /at least one day/],
    [{ operatingDays: ['Funday'] }, /at least one day/],
    [{ operatingHours: { ...rules().operatingHours, Monday: { open: '18:00', close: '09:00' } } }, /closing time after/],
    [{ operatingHours: { ...rules().operatingHours, Friday: { open: '25:00', close: '26:00' } } }, /closing time after/],
    [{ operatingHours: { ...rules().operatingHours, Friday: null } }, /closing time after/]
  ];
  for (const [change, reason] of cases) {
    assert.match(operationsProblem(rules(change)) || '', reason, JSON.stringify(change));
  }
});

test('a closed day can have any hours', () => {
  // Sunday is not an open day here, so its times are not checked
  assert.equal(operationsProblem(rules({ operatingHours: { ...rules().operatingHours, Sunday: { open: '', close: '' } } })), null);
});

test('a payment QR must be a picture or a PDF', () => {
  for (const ok of [null, '', 'data:image/png;base64,AAAA', 'data:application/pdf;base64,JVBE']) assert.equal(qrProblem(ok), null, String(ok));
  for (const bad of ['javascript:alert(1)', 'https://example.com/qr.png', 'data:text/html;base64,PHNjcmlwdD4=', 42]) {
    assert.match(qrProblem(bad) || '', /JPG, PNG or PDF/, String(bad));
  }
});

test('shop pictures must be uploaded images or web links, and the gallery holds 12', () => {
  const png = 'data:image/png;base64,AAAA';
  assert.equal(brandingProblem({}), null);
  assert.equal(brandingProblem({ logo: png, banner: 'https://images.unsplash.com/photo-1.jpg', gallery: [png, 'https://example.com/a.webp'] }), null);
  assert.equal(brandingProblem({ logo: null, banner: '', gallery: [] }), null);
  for (const bad of ['javascript:alert(1)', 'data:text/html;base64,PGI+', 'data:application/pdf;base64,JVBE', 'ftp://x/y.png', 42]) {
    assert.match(brandingProblem({ logo: bad }) || '', /picture/, String(bad));
    assert.match(brandingProblem({ gallery: [png, bad] }) || '', /picture/, String(bad));
  }
  assert.match(brandingProblem({ gallery: Array(13).fill(png) }) || '', /12 photos/);
  assert.match(brandingProblem({ gallery: png }) || '', /12 photos/);
});

// --- Through the API ---

let admin, caterer;
before(async () => {
  admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Settings Kitchen' });
});

const profile = async (token = caterer.token) => (await call('GET', '/provider/profile', token)).data.profile;

test('order rules are saved, and bad ones are refused without changing anything', async () => {
  const saved = await call('PUT', '/provider/profile/operations', caterer.token, rules());
  assert.equal(saved.status, 200, saved.data?.message);
  assert.equal((await profile()).leadTimeDays, 5);

  const bad = await call('PUT', '/provider/profile/operations', caterer.token, rules({ leadTimeDays: -3, minimumOrderValue: 100 }));
  assert.equal(bad.status, 400);
  assert.match(bad.data.message, /1 to 30/);
  const after = await profile();
  assert.equal(after.leadTimeDays, 5);
  assert.equal(after.minimumOrderValue, 800);
});

test('saving some order rules keeps the others', async () => {
  await call('PUT', '/provider/profile/operations', caterer.token, rules({ deliveryRadius: 60 }));
  const r = await call('PUT', '/provider/profile/operations', caterer.token, { leadTimeDays: 7 });
  assert.equal(r.status, 200, r.data?.message);
  const after = await profile();
  assert.equal(after.leadTimeDays, 7);
  assert.equal(after.deliveryRadius, 60);
  assert.deepEqual(after.operatingDays, ['Monday', 'Friday']);
});

test('saving bank details keeps fields that were not sent, and refuses a bad QR', async () => {
  await call('PUT', '/provider/profile/financial', caterer.token, { bankName: 'Maybank', accountHolderName: 'Settings Kitchen', bankAccount: '1111222233' });
  const r = await call('PUT', '/provider/profile/financial', caterer.token, { accountHolderName: 'Settings Kitchen Sdn Bhd' });
  assert.equal(r.status, 200, r.data?.message);
  let after = await profile();
  assert.equal(after.bankName, 'Maybank');
  assert.equal(after.accountHolderName, 'Settings Kitchen Sdn Bhd');

  const qr = await call('PUT', '/provider/profile/financial', caterer.token, { bankQr: 'javascript:alert(1)' });
  assert.equal(qr.status, 400);
  after = await profile();
  assert.notEqual(after.bankQr, 'javascript:alert(1)');
});

test('a bad shop picture is refused and the old one kept', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal((await call('PUT', '/provider/profile/branding', caterer.token, { logo: png, aboutUs: 'Home cooking.' })).status, 200);
  const bad = await call('PUT', '/provider/profile/branding', caterer.token, { logo: 'javascript:alert(1)', aboutUs: 'Changed' });
  assert.equal(bad.status, 400);
  const after = await profile();
  assert.equal(after.logo, png);
  assert.equal(after.aboutUs, 'Home cooking.');
});

test('a new account number waits for admin approval; customers keep seeing the old one until then', async () => {
  const pay = async () => (await call('GET', `/payment/${caterer.id}`, (await createCustomer()).token)).data.profile.bankAccount;
  assert.equal(await pay(), '1111222233');

  await call('PUT', '/provider/profile/financial', caterer.token, { bankAccount: '9999888877' });
  assert.equal(await pay(), '1111222233', 'still the approved account');

  // The admin rejects it: nothing changes and nothing is left pending
  const rejected = await call('PUT', `/admin/providers/${caterer.id}/pending-changes/reject`, admin, { fields: ['bankAccount'] });
  assert.equal(rejected.status, 200, rejected.data?.message);
  assert.equal(await pay(), '1111222233');
  assert.equal((await call('PUT', `/admin/providers/${caterer.id}/pending-changes/reject`, admin)).status, 400, 'nothing left to review');

  // Asked again and approved: the new number is live
  await call('PUT', '/provider/profile/financial', caterer.token, { bankAccount: '9999888877' });
  const approved = await call('PUT', `/admin/providers/${caterer.id}/pending-changes/approve`, admin);
  assert.equal(approved.status, 200, approved.data?.message);
  assert.deepEqual(approved.data.resolved, ['bankAccount']);
  assert.equal(await pay(), '9999888877');
});

test('a replacement document waits for approval, then replaces the old one', async () => {
  const doc = 'data:application/pdf;base64,JVBERi0xLjQK';
  const bad = await call('POST', '/provider/upload-document', caterer.token, { documentType: 'foodLicense', documentData: 'data:text/html;base64,PGI+' });
  assert.equal(bad.status, 400);
  assert.equal((await call('POST', '/provider/upload-document', caterer.token, { documentType: 'passport', documentData: doc })).status, 400);

  const sent = await call('POST', '/provider/upload-document', caterer.token, { documentType: 'foodLicense', documentData: doc });
  assert.equal(sent.status, 200, sent.data?.message);
  const approved = await call('PUT', `/admin/providers/${caterer.id}/pending-changes/approve`, admin, { fields: ['foodLicense'] });
  assert.deepEqual(approved.data.resolved, ['foodLicense']);
  const record = (await call('GET', `/admin/users/${caterer.id}`, admin)).data;
  assert.equal((record.user ?? record).foodLicense, doc);
});

test('changing the password needs the current one', async () => {
  const wrong = await call('PUT', '/provider/change-password', caterer.token, { currentPassword: 'nope', newPassword: 'newsecret1' });
  assert.equal(wrong.status, 400);
  const short = await call('PUT', '/provider/change-password', caterer.token, { currentPassword: 'secret123', newPassword: '123' });
  assert.equal(short.status, 400);
  const ok = await call('PUT', '/provider/change-password', caterer.token, { currentPassword: 'secret123', newPassword: 'newsecret1' });
  assert.equal(ok.status, 200, ok.data?.message);
  assert.ok(await login(caterer.email, 'newsecret1'));
});

test('a rejected application keeps the caterer out of the portal and the listings', async () => {
  const applicant = await createProvider(admin, { approve: false, businessName: 'Rejected Kitchen' });
  const r = await call('PUT', `/admin/providers/${applicant.id}/reject`, admin, { reason: 'The food licence has expired.' });
  assert.equal(r.status, 200, r.data?.message);
  assert.equal(r.data.user.approvalStatus, 'rejected');
  assert.equal(r.data.user.rejectionReason, 'The food licence has expired.');

  const token = await login(applicant.email, 'secret123');
  assert.equal((await call('GET', '/provider/profile', token)).status, 403);
  assert.equal((await call('POST', '/menu/packages', token, { name: 'X', price: 1, minPax: 1, maxPax: 2 })).status, 403);
  assert.ok(!(await call('GET', '/caterers')).data.some(c => c._id === applicant.id));

  // Only providers can be rejected
  const customer = await createCustomer();
  assert.equal((await call('PUT', `/admin/providers/${customer.id}/reject`, admin, { reason: 'x' })).status, 404);
});

test('opening a chat marks its messages read', async () => {
  const customer = await createCustomer();
  for (const message of ['Hello', 'Are you free on 3 March?']) {
    assert.equal((await call('POST', '/chat/send', customer.token, { receiverId: caterer.id, message })).status, 201);
  }
  const unread = async () => (await call('GET', '/chat/unread-count', caterer.token)).data.unreadCount;
  assert.equal(await unread(), 2);
  assert.equal((await call('PUT', `/chat/read/${customer.id}`, caterer.token)).status, 200);
  assert.equal(await unread(), 0);
  // Reading only touches messages sent to you
  assert.equal((await call('GET', '/chat/unread-count', customer.token)).data.unreadCount, 0);
});

test('equipment goes back on the shelf at check-in, less anything lost or damaged', async () => {
  const plates = (await call('POST', '/inventory/items', caterer.token, {
    itemType: 'equipment', itemName: 'Plates', category: 'Other Equipment', totalQuantity: 100, lowStockThreshold: 30
  })).data;
  const list = (await call('POST', '/inventory/pack-lists', caterer.token, {
    eventName: 'Kenduri', eventDate: '2027-11-20', eventLocation: 'Ipoh', guestCount: 80,
    equipment: [{ equipmentId: plates._id, quantity: 80 }]
  })).data;
  const stock = async () => (await call('GET', `/inventory/items/${plates._id}`, caterer.token)).data;

  assert.equal((await call('POST', `/inventory/pack-lists/${list._id}/check-out`, caterer.token, { checkedOutBy: { name: 'Ali' } })).status, 200);
  assert.equal((await stock()).availableQuantity, 20);
  const low = (await call('GET', '/inventory/alerts/low-stock', caterer.token)).data;
  assert.ok(low.some(item => item._id === plates._id), 'only 20 left, at or under the alert level of 30');

  // Checking in before naming who did it is refused
  assert.equal((await call('POST', `/inventory/pack-lists/${list._id}/check-in`, caterer.token, {})).status, 400);
  const tooMany = await call('POST', `/inventory/pack-lists/${list._id}/check-in`, caterer.token, {
    checkedInBy: { name: 'Siti' }, damageReport: { hasDamage: true, items: [{ equipmentId: plates._id, issueType: 'broken', quantity: 81 }] }
  });
  assert.equal(tooMany.status, 400);

  const back = await call('POST', `/inventory/pack-lists/${list._id}/check-in`, caterer.token, {
    checkedInBy: { name: 'Siti' },
    damageReport: { hasDamage: true, items: [{ equipmentId: plates._id, issueType: 'broken', quantity: 3 }, { equipmentId: plates._id, issueType: 'lost', quantity: 2 }] }
  });
  assert.equal(back.status, 200, back.data?.message);
  const after = await stock();
  assert.equal(after.availableQuantity, 20 + 75);
  assert.equal(after.inUseQuantity, 0);
  assert.equal((await call('POST', `/inventory/pack-lists/${list._id}/check-in`, caterer.token, { checkedInBy: { name: 'Siti' } })).status, 400, 'only once');

  const stats = await call('GET', '/inventory/statistics', caterer.token);
  assert.equal(stats.status, 200, stats.data?.message);
});
