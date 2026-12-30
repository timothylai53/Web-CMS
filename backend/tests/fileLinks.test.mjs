import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, upload, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData } from './helpers.mjs';
import { signFileLink, checkFileLink, signPrivateLinks, withoutLinkSignature, LINK_LIFETIME_MS } from '../utils/fileLinks.js';

after(cleanupTestData);

const SECRET = 'test-secret';
const SLIP = '/uploads/slips/slip-0123456789abcdef0123456789abcdef.png';
const queryOf = link => Object.fromEntries(new URL(link, 'http://x').searchParams);

// The signing rules on their own

test('a private file link is signed and opens until it expires', () => {
  const now = Date.UTC(2026, 11, 30, 9, 0);
  const link = signFileLink(SLIP, { secret: SECRET, now });
  assert.match(link, /^\/uploads\/slips\/slip-[a-f0-9]{32}\.png\?expires=\d+&sig=[a-f0-9]{64}$/);
  const { expires, sig } = queryOf(link);
  assert.equal(checkFileLink(SLIP, expires, sig, { secret: SECRET, now }), true);
  assert.equal(checkFileLink(SLIP, expires, sig, { secret: SECRET, now: now + LINK_LIFETIME_MS + 60 * 60 * 1000 }), false, 'expired');
});

test('a signature only opens the file it was made for, with the same secret', () => {
  const now = Date.now();
  const { expires, sig } = queryOf(signFileLink(SLIP, { secret: SECRET, now }));
  assert.equal(checkFileLink(SLIP.replace('0123', '9999'), expires, sig, { secret: SECRET, now }), false, 'other file');
  assert.equal(checkFileLink(SLIP, String(Number(expires) + 3600), sig, { secret: SECRET, now }), false, 'longer expiry');
  assert.equal(checkFileLink(SLIP, expires, sig, { secret: 'other', now }), false, 'other secret');
  assert.equal(checkFileLink(SLIP, expires, 'abc', { secret: SECRET, now }), false, 'short signature');
  assert.equal(checkFileLink(SLIP, undefined, undefined, { secret: SECRET, now }), false, 'no signature');
});

test('API answers sign slips, quote PDFs and chat files, and leave photos alone', () => {
  const body = JSON.stringify({
    order: { transferSlip: { url: SLIP } },
    quote: { quotationPdfUrl: '/uploads/quotations/quotation-0123456789abcdef0123456789abcdef.pdf' },
    messages: [{ fileUrl: '/uploads/chat/chat-0123456789abcdef0123456789abcdef.png' }],
    pkg: { image: '/uploads/packages/package-1.png' },
    note: 'see /uploads/slips/x.png'
  }, signPrivateLinks);
  const data = JSON.parse(body);
  assert.match(data.order.transferSlip.url, /\?expires=\d+&sig=/);
  assert.match(data.quote.quotationPdfUrl, /\?expires=\d+&sig=/);
  assert.match(data.messages[0].fileUrl, /\?expires=\d+&sig=/);
  assert.equal(data.pkg.image, '/uploads/packages/package-1.png');
  assert.equal(data.note, 'see /uploads/slips/x.png');
});

test('a signed link sent back to the API is stored without its signature', () => {
  assert.equal(withoutLinkSignature(signFileLink(SLIP, { secret: SECRET })), SLIP);
  assert.equal(withoutLinkSignature(SLIP), SLIP);
  assert.equal(withoutLinkSignature(null), null);
});

// Through the running server

let caterer, customer, pkg;
const QUOTE = {
  customerName: 'Mira', email: 'mira@test.local', phoneNumber: '0123',
  eventDate: '2027-11-13', eventTime: '12:00', location: 'Dewan Klang', numberOfGuests: 40,
  selectedFoods: ['Nasi Lemak']
};
const bare = link => link.split('?')[0];

before(async () => {
  const admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Link Kitchen' });
  customer = await createCustomer({ fullName: 'Mira' });
  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Link pkg', price: 20, minPax: 10, maxPax: 200 })).data.package;
});

test('a transfer slip opens from the link the API gives, and not from its bare address', async () => {
  const quotation = (await call('POST', '/quotations', customer.token, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 700 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  const order = (await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
  const sent = await upload(`/orders/${order._id}/transfer-slip`, customer.token, 'slip', { name: 'slip.png', type: 'image/png', content: 'png' });
  assert.equal(sent.status, 200, sent.data?.message);
  const link = sent.data.order.transferSlip.url;

  assert.equal((await fetch(API + link)).status, 200);
  const plain = await fetch(API + bare(link));
  assert.equal(plain.status, 403);
  assert.match(await plain.text(), /expired|isn't valid/);
  assert.equal((await fetch(API + link.replace(/sig=./, 'sig=0'))).status, 403, 'tampered');
  assert.equal((await fetch(`${API}/uploads/slips/../packages/x.png`)).status, 404);
});

test('a quote PDF link sent back by the caterer is accepted and opens for the customer', async () => {
  const quotation = (await call('POST', '/quotations', customer.token, { providerId: caterer.id, packageId: pkg._id, ...QUOTE })).data.quotation;
  const pdf = await upload('/quotations/upload-pdf', caterer.token, 'pdf', { name: 'q.pdf', type: 'application/pdf', content: '%PDF-1.4 test' });
  assert.equal(pdf.status, 201, pdf.data?.message);
  const saved = await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 700, quotationPdfUrl: pdf.data.pdfPath });
  assert.equal(saved.status, 200, saved.data?.message);

  const mine = (await call('GET', '/quotations/my-quotations', customer.token)).data;
  const listed = (Array.isArray(mine) ? mine : mine.quotations).find(q => q._id === quotation._id);
  assert.equal(bare(listed.quotationPdfUrl), bare(pdf.data.pdfPath));
  assert.equal((await fetch(API + listed.quotationPdfUrl)).status, 200);
  assert.equal((await fetch(API + bare(listed.quotationPdfUrl))).status, 403);
});

test('chat files need the signed link; package photos stay public', async () => {
  const file = await upload('/chat/send-file', customer.token, 'file', { name: 'menu.png', type: 'image/png', content: 'png' }, { receiverId: caterer.id });
  assert.equal(file.status, 201, file.data?.message);
  assert.equal((await fetch(API + file.data.fileUrl)).status, 200);
  assert.equal((await fetch(API + bare(file.data.fileUrl))).status, 403);

  const photo = await upload('/menu/packages/upload-image', caterer.token, 'image', { name: 'p.png', type: 'image/png', content: 'png' });
  assert.equal(photo.data.imagePath.includes('?'), false);
  assert.equal((await fetch(API + photo.data.imagePath)).status, 200);
});
