import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { API, call, upload, login, ACCOUNTS, createProvider, createCustomer, cleanupTestData, withDb } from './helpers.mjs';

after(cleanupTestData);

// One caterer's records, then every way someone else might try to reach them: another customer,
// another caterer, and nobody signed in. Each attempt must be refused and change nothing.
let admin, caterer, rival, customer, stranger;
let pkg, food, item, packList, quotation, order, notification;

before(async () => {
  admin = await login(...ACCOUNTS.admin);
  caterer = await createProvider(admin, { businessName: 'Owner Kitchen' });
  rival = await createProvider(admin, { businessName: 'Rival Kitchen' });
  customer = await createCustomer({ fullName: 'Owner Customer' });
  stranger = await createCustomer({ fullName: 'Stranger' });

  pkg = (await call('POST', '/menu/packages', caterer.token, { name: 'Owner Feast', price: 20, minPax: 10, maxPax: 200 })).data.package;
  food = (await call('POST', '/menu/foods', caterer.token, { name: 'Owner Rendang', category: 'main', packageIds: [pkg._id] })).data.food;
  item = (await call('POST', '/inventory/items', caterer.token, {
    itemType: 'equipment', itemName: 'Owner Chairs', category: 'Other Equipment', totalQuantity: 40
  })).data;
  packList = (await call('POST', '/inventory/pack-lists', caterer.token, {
    eventName: 'Owner Event', eventDate: '2027-09-10', eventLocation: 'Ipoh', guestCount: 20,
    equipment: [{ equipmentId: item._id, quantity: 20 }]
  })).data;

  quotation = (await call('POST', '/quotations', customer.token, {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Owner Customer', email: 'owner@test.local',
    phoneNumber: '0123', eventDate: '2027-09-10', eventTime: '12:00', location: 'Ipoh', numberOfGuests: 50
  })).data.quotation;
  await call('PUT', `/quotations/${quotation._id}`, caterer.token, { status: 'quoted', quotedAmount: 1000 });
  await call('PUT', `/quotations/${quotation._id}/accept`, customer.token);
  order = (await call('POST', '/orders', customer.token, { quotationId: quotation._id, paymentMethod: 'manual_transfer' })).data.order;
  notification = (await call('GET', '/notifications', customer.token)).data.notifications[0];

  for (const [name, value] of Object.entries({ pkg, food, item, packList, quotation, order, notification })) {
    assert.ok(value?._id, `set-up made ${name}`);
  }
});

const refused = (r, label) => assert.ok([401, 403, 404].includes(r.status), `${label}: got ${r.status} ${r.data?.message ?? ''}`);

test("another customer can't see or act on someone else's order or quote", async () => {
  const attempts = [
    ['GET', `/orders/${order._id}`],
    ['PUT', `/orders/${order._id}/cancel`, { reason: 'not mine' }],
    ['PUT', `/orders/${order._id}/cancel-request`, { reason: 'not mine' }],
    ['POST', `/orders/${order._id}/verify-payment`],
    ['GET', `/quotations/${quotation._id}`],
    ['PUT', `/quotations/${quotation._id}/accept`],
    ['PUT', `/quotations/${quotation._id}/reject`],
    ['PUT', `/notifications/${notification._id}/read`],
    ['POST', '/reviews', { orderId: order._id, rating: 1, comment: 'not mine' }]
  ];
  for (const [method, path, body] of attempts) refused(await call(method, path, stranger.token, body), `${method} ${path}`);

  const slip = await upload(`/orders/${order._id}/transfer-slip`, stranger.token, 'slip', { name: 's.jpg', type: 'image/jpeg', content: 'x' });
  refused(slip, 'transfer slip');

  const still = (await call('GET', `/orders/${order._id}`, customer.token)).data;
  assert.equal(still.status, 'pending');
  assert.equal(still.cancellationRequest ?? null, null);
  assert.equal(still.transferSlip ?? null, null);
  const mine = (await call('GET', '/notifications', customer.token)).data.notifications.find(n => n._id === notification._id);
  assert.equal(mine.read, false);
});

test("a customer can't use caterer or admin tools", async () => {
  const attempts = [
    ['GET', '/orders'],
    ['PUT', `/orders/${order._id}/status`, { status: 'confirmed' }],
    ['PUT', `/orders/${order._id}/payment`, { paymentStatus: 'paid' }],
    ['PUT', `/quotations/${quotation._id}`, { quotedAmount: 1 }],
    ['POST', '/menu/packages', { name: 'Fake', price: 1, minPax: 1, maxPax: 2 }],
    ['GET', '/inventory/items'],
    ['GET', '/provider/profile'],
    ['GET', '/admin/users'],
    ['GET', '/admin/statistics'],
    ['PUT', '/admin/config', { maintenanceMode: true }],
    ['GET', '/users']
  ];
  for (const [method, path, body] of attempts) refused(await call(method, path, customer.token, body), `${method} ${path}`);
  assert.equal((await call('GET', `/orders/${order._id}`, customer.token)).data.paymentStatus, 'pending_verification');
});

test("another caterer can't touch someone else's orders, quotes, menu or stock", async () => {
  const attempts = [
    ['GET', `/orders/${order._id}`],
    ['PUT', `/orders/${order._id}/status`, { status: 'confirmed' }],
    ['PUT', `/orders/${order._id}/payment`, { paymentStatus: 'paid' }],
    ['PUT', `/orders/${order._id}/delivery`, { deliveryStatus: 'delivered' }],
    ['PUT', `/orders/${order._id}/refund`],
    ['PUT', `/orders/${order._id}/cancel-request/decline`],
    ['DELETE', `/orders/${order._id}`],
    ['GET', `/quotations/${quotation._id}`],
    ['PUT', `/quotations/${quotation._id}`, { quotedAmount: 1 }],
    ['DELETE', `/quotations/${quotation._id}`],
    ['PUT', `/menu/packages/${pkg._id}`, { price: 1 }],
    ['DELETE', `/menu/packages/${pkg._id}`],
    ['PUT', `/menu/foods/${food._id}`, { name: 'Taken' }],
    ['DELETE', `/menu/foods/${food._id}`],
    ['GET', `/inventory/items/${item._id}`],
    ['PUT', `/inventory/items/${item._id}`, { totalQuantity: 1 }],
    ['POST', `/inventory/items/${item._id}/adjust-stock`, { adjustment: -10, reason: 'x' }],
    ['DELETE', `/inventory/items/${item._id}`],
    ['GET', `/inventory/pack-lists/${packList._id}`],
    ['PUT', `/inventory/pack-lists/${packList._id}`, { eventName: 'Taken' }],
    ['POST', `/inventory/pack-lists/${packList._id}/check-out`, { checkedOutBy: { name: 'x' } }],
    ['DELETE', `/inventory/pack-lists/${packList._id}`],
    ['POST', '/inventory/pack-lists/from-order', { orderId: order._id }]
  ];
  for (const [method, path, body] of attempts) refused(await call(method, path, rival.token, body), `${method} ${path}`);

  // Nothing in their lists, and nothing changed
  const theirOrders = (await call('GET', '/orders', rival.token)).data;
  assert.ok(!theirOrders.some(o => o._id === order._id));
  assert.ok(!(await call('GET', '/quotations', rival.token)).data.some(q => q._id === quotation._id));
  assert.ok(!(await call('GET', '/inventory/items', rival.token)).data.some(i => i._id === item._id));

  const o = (await call('GET', `/orders/${order._id}`, caterer.token)).data;
  assert.deepEqual([o.status, o.paymentStatus], ['pending', 'pending_verification']);
  assert.equal((await call('GET', `/quotations/${quotation._id}`, caterer.token)).data.quotedAmount, 1000);
  assert.equal((await call('GET', `/menu/packages/${pkg._id}`)).data.price, 20);
  const stock = (await call('GET', `/inventory/items/${item._id}`, caterer.token)).data;
  assert.equal(stock.totalQuantity, 40);
  assert.equal((await call('GET', `/inventory/pack-lists/${packList._id}`, caterer.token)).data.eventName, 'Owner Event');
});

test('signed-out visitors are asked to sign in for anything private', async () => {
  for (const path of ['/orders/my-orders', `/orders/${order._id}`, `/quotations/${quotation._id}`, '/notifications',
    '/chat/conversations', '/users/profile', '/inventory/items', '/provider/profile', '/admin/users', '/reviews/mine']) {
    assert.equal((await call('GET', path)).status, 401, path);
  }
});

test('extra fields in a request never change who owns something or what it costs', async () => {
  // A caterer can't move a package to someone else, or set its own rating
  const moved = await call('PUT', `/menu/packages/${pkg._id}`, caterer.token, { providerId: rival.id, price: 22 });
  assert.equal(moved.status, 200, moved.data?.message);
  assert.equal(moved.data.package.providerId, caterer.id);

  // A customer can't make themselves an admin or approve themselves
  await call('PUT', '/users/profile', stranger.token, { role: 'superadmin', approvalStatus: 'approved', isActive: true, fullName: 'Stranger' });
  const me = (await call('GET', '/users/profile', stranger.token)).data;
  assert.equal(me.role, 'customer');
  refused(await call('GET', '/admin/users', stranger.token), 'still not an admin');

  // A quote request can't arrive already priced or accepted
  const sneaky = await call('POST', '/quotations', stranger.token, {
    providerId: caterer.id, packageId: pkg._id, customerName: 'Stranger', email: 's@test.local', phoneNumber: '0123',
    eventDate: '2027-10-02', eventTime: '12:00', location: 'Ipoh', numberOfGuests: 30,
    status: 'accepted', quotedAmount: 1, userId: customer.id
  });
  assert.equal(sneaky.status, 201, sneaky.data?.message);
  assert.equal(sneaky.data.quotation.status, 'pending');
  assert.equal(sneaky.data.quotation.quotedAmount ?? null, null);
  const owner = sneaky.data.quotation.userId;
  assert.equal(String(owner?._id ?? owner), stranger.id);
});

test('filters in the address only ever match plain values', async () => {
  // Hide the rival caterer: its dishes must not be listed anywhere public
  const hidden = (await call('POST', '/menu/foods', rival.token, { name: 'Hidden Laksa', category: 'main' })).data.food;
  assert.ok(hidden?._id);
  await withDb(async () => {
    const { default: User } = await import('../models/User.js');
    await User.updateOne({ _id: rival.id }, { isActive: false });
  });

  for (const path of ['/menu/foods', `/menu/foods?providerId=${rival.id}`, `/menu/foods?providerId[$ne]=${caterer.id}`,
    '/menu/foods/available', `/menu/foods/available?providerId[$ne]=${caterer.id}`]) {
    const r = await call('GET', path);
    assert.equal(r.status, 200, path);
    assert.ok(!r.data.some(f => f._id === hidden._id), `${path} lists a hidden caterer's dish`);
  }
  // Asking for one caterer still gives just theirs
  const theirs = (await call('GET', `/menu/foods?providerId=${caterer.id}`)).data;
  assert.ok(theirs.length >= 1 && theirs.every(f => f.providerId === caterer.id));

  const r = await fetch(`${API}/menu/packages?providerId[$ne]=${caterer.id}`);
  assert.ok(!(await r.json()).some(p => String(p.providerId?._id ?? p.providerId) === rival.id));
});

test('a search with symbols in it is taken literally', async () => {
  for (const search of ['(', 'Owner (', '.*']) {
    const r = await call('GET', `/inventory/items?search=${encodeURIComponent(search)}`, caterer.token);
    assert.equal(r.status, 200, `${search}: ${r.data?.message}`);
    if (search === '.*') assert.equal(r.data.length, 0, '.* is not a wildcard');
  }
  assert.equal((await call('GET', '/inventory/items?search=owner%20chairs', caterer.token)).data.length, 1);
});

test('chat messages and request bodies have sensible size limits', async () => {
  const long = await call('POST', '/chat/send', customer.token, { receiverId: caterer.id, message: 'x'.repeat(5001) });
  assert.equal(long.status, 400);
  assert.match(long.data.message, /5000/);
  assert.equal((await call('POST', '/chat/send', customer.token, { receiverId: caterer.id, message: 'x'.repeat(5000) })).status, 201);

  // Ordinary routes refuse a huge body; the profile pages, which send pictures, still take one
  const huge = 'x'.repeat(2 * 1024 * 1024);
  assert.equal((await call('PUT', '/users/profile', customer.token, { fullName: 'A', address: huge })).status, 413);
  const branding = await call('PUT', '/provider/profile/branding', caterer.token, { aboutUs: 'Fresh food.', logo: `data:image/png;base64,${huge}` });
  assert.notEqual(branding.status, 413);
});

test('no reply ever carries a password hash or reset token', async () => {
  const secret = /"(password|resetPasswordTokenHash|resetPasswordExpiresAt)"\s*:/;
  const reads = [
    [admin, ['/admin/providers/pending', '/admin/providers/approved', '/admin/providers', '/admin/customers', '/admin/users',
      `/admin/users/${caterer.id}`, `/admin/users/${customer.id}`, '/admin/caterers', '/admin/logs', '/admin/activity', '/users']],
    [caterer.token, ['/provider/profile', '/orders', '/quotations', `/orders/${order._id}`, '/chat/conversations', `/chat/messages/${customer.id}`]],
    [customer.token, ['/users/profile', '/orders/my-orders', '/quotations/my-quotations', `/provider/public/${caterer.id}`, `/payment/${caterer.id}`]],
    [null, ['/caterers', `/caterers/${caterer.id}`, '/auth/providers', '/menu/packages', `/menu/packages/${pkg._id}`]]
  ];
  for (const [token, paths] of reads) {
    for (const path of paths) {
      const r = await call('GET', path, token);
      assert.equal(r.status, 200, `${path}: ${r.data?.message}`);
      assert.doesNotMatch(JSON.stringify(r.data), secret, path);
    }
  }
});
