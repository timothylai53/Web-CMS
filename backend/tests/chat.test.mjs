import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, upload, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData, withDb } from './helpers.mjs';

after(cleanupTestData);

let admin, customer, customerId, caterer;
before(async () => {
  admin = await login(...ACCOUNTS.admin);
  customer = await login(...ACCOUNTS.customer);
  customerId = (await call('GET', '/users/profile', customer)).data._id;
  caterer = await createProvider(admin);
});

test('a long conversation shows its newest messages', async () => {
  const start = Date.now() - 1000 * 60 * 60;
  await withDb(async () => {
    const { default: Message } = await import('../models/Message.js');
    await Message.insertMany(Array.from({ length: 205 }, (_, i) => ({
      sender: i % 2 ? customerId : caterer.id,
      receiver: i % 2 ? caterer.id : customerId,
      message: `message ${i}`,
      createdAt: new Date(start + i * 1000)
    })));
  });

  const messages = (await call('GET', `/chat/messages/${caterer.id}`, customer)).data;
  assert.equal(messages.length, 200);
  assert.equal(messages[0].message, 'message 5');
  assert.equal(messages.at(-1).message, 'message 204');
});

test('an uploaded chat file is saved with an extension that matches its type', async () => {
  const r = await upload('/chat/send-file', customer, 'file',
    { name: 'page.html', type: 'text/plain', content: '<script>alert(1)</script>' }, { receiverId: caterer.id });
  assert.equal(r.status, 201, r.data?.message);
  assert.match(r.data.fileUrl, /\.txt\?expires=/);

  const file = await fetch(API + r.data.fileUrl);
  assert.match(file.headers.get('content-type'), /^text\/plain/);
  assert.equal(file.headers.get('x-content-type-options'), 'nosniff');
});

test('package and dish photos are saved as images whatever the file is called', async () => {
  const photo = { name: 'photo.html', type: 'image/png', content: 'not really a png' };
  const pkg = await upload('/menu/packages/upload-image', caterer.token, 'image', photo);
  assert.equal(pkg.status, 201, pkg.data?.message);
  assert.match(pkg.data.imagePath, /\.png$/);
  const dish = await upload('/menu/foods/upload-image', caterer.token, 'image', photo);
  assert.match(dish.data.imagePath, /\.png$/);
});

const send = (token, receiverId, message = 'Hello') => call('POST', '/chat/send', token, { receiverId, message });

test('customers cannot message other customers, nor caterers other caterers', async () => {
  const other = await createCustomer();
  const r = await send(customer, other.id);
  assert.equal(r.status, 403);
  assert.match(r.data.message, /customers and caterers/);

  const rival = await createProvider(admin);
  assert.equal((await send(caterer.token, rival.id)).status, 403);
});

test('customers can message a live caterer, but not one waiting for approval', async () => {
  const fresh = await createProvider(admin);
  assert.equal((await send(customer, fresh.id)).status, 201);

  const pending = await createProvider(admin, { approve: false });
  assert.equal((await send(customer, pending.id)).status, 403);
});

test('a caterer can message a customer only once they have been in touch', async () => {
  const shop = await createProvider(admin);
  const stranger = await createCustomer();
  const cold = await send(shop.token, stranger.id);
  assert.equal(cold.status, 403);
  assert.match(cold.data.message, /quote, order or message/);

  assert.equal((await send(stranger.token, shop.id, 'Do you cater weddings?')).status, 201);
  assert.equal((await send(shop.token, stranger.id, 'Yes we do')).status, 201);
});

test('a file follows the same rules as a text message', async () => {
  const other = await createCustomer();
  const r = await upload('/chat/send-file', customer, 'file', { name: 'note.txt', type: 'text/plain', content: 'hi' }, { receiverId: other.id });
  assert.equal(r.status, 403);
});

test('the super admin can message anyone, and be replied to', async () => {
  const someone = await createCustomer();
  const adminId = (await call('GET', '/users/profile', admin)).data._id;
  assert.equal((await send(admin, someone.id)).status, 201);
  assert.equal((await send(someone.token, adminId)).status, 201);
});

test('the conversation list shows each contact once, newest first, with the last message and unread count', async () => {
  const me = await createCustomer({ fullName: 'Lists Customer' });
  const first = await createProvider(admin, { businessName: 'First Chat Kitchen' });
  const second = await createProvider(admin, { businessName: 'Second Chat Kitchen' });
  const send = (token, receiverId, message) => call('POST', '/chat/send', token, { receiverId, message });

  await send(me.token, first.id, 'Hello first');
  await send(first.token, me.id, 'Hi! How many guests?');
  await send(first.token, me.id, 'And which date?');
  await send(me.token, second.id, 'Hello second');

  const list = (await call('GET', '/chat/conversations', me.token)).data;
  assert.deepEqual(list.map(c => c.user.businessName), ['Second Chat Kitchen', 'First Chat Kitchen']);
  assert.equal(list[0].lastMessage.message, 'Hello second');
  assert.equal(list[0].unreadCount, 0);
  assert.equal(list[1].lastMessage.message, 'And which date?');
  assert.equal(list[1].lastMessage.messageType, 'text');
  assert.equal(String(list[1].lastMessage.sender), first.id);
  assert.equal(list[1].unreadCount, 2);
  for (const key of ['password', 'bankAccount']) assert.ok(!(key in list[1].user), `leaked ${key}`);
});
