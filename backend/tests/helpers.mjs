// Shared helpers for the API tests.
// The tests call the running backend: start it with `npm start` (after `npm run seed`)
// and then run `npm test` in another terminal.

import fs from 'fs';

export const API = 'http://localhost:5000/api';

export const ACCOUNTS = {
  customer: ['customer@example.com', 'customer123'],
  provider: ['provider@catering.com', 'provider123'],
  admin: ['superadmin@catering.com', 'superadmin123']
};

// A multipart upload, the way the browser sends files
export const upload = async (path, token, field, { name, type, content }, extra = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(extra)) form.append(key, value);
  form.append(field, new Blob([content], { type }), name);
  const res = await fetch(API + path, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
};

export const call = async (method, path, token, body) => {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
};

export const login = async (email, password) => {
  const { status, data } = await call('POST', '/auth/login', null, { email, password });
  if (status !== 200) throw new Error(`Login failed for ${email}: ${status} ${data?.message}`);
  return data.token;
};

let counter = 0;
export const uniq = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

// Registers a provider and (optionally) approves it. Returns { id, email, token? }.
export const createProvider = async (adminToken, { approve = true, businessName } = {}) => {
  const id = uniq();
  const email = `prov${id}@test.local`;
  const r = await call('POST', '/auth/register', null, {
    username: `prov${id}`, email, password: 'secret123', role: 'cateringProvider',
    fullName: 'Test Provider', phone: '0123456789', businessName: businessName || `Test Biz ${id}`,
    address: '1 Jalan Ujian, Ipoh, Perak'
  });
  if (r.status !== 201) throw new Error(`Provider register failed: ${r.status} ${r.data?.message}`);
  const providerId = r.data.user.id;
  if (approve) {
    const a = await call('PUT', `/admin/providers/${providerId}/approve`, adminToken);
    if (a.status !== 200) throw new Error(`Approve failed: ${a.status}`);
    return { id: providerId, email, token: await login(email, 'secret123') };
  }
  return { id: providerId, email };
};

// Registers a customer. Returns { id, email, token }.
export const createCustomer = async ({ fullName = 'Test Customer' } = {}) => {
  const id = uniq();
  const email = `cust${id}@test.local`;
  const r = await call('POST', '/auth/register', null, {
    username: `cust${id}`, email, password: 'secret123', fullName, phone: '0123456789'
  });
  if (r.status !== 201) throw new Error(`Customer register failed: ${r.status} ${r.data?.message}`);
  return { id: r.data.user.id, email, token: await login(email, 'secret123') };
};

// Runs fn with a MongoDB connection, for checks the API can't show (a stored reset token, say)
// and for clean-up. Uses the backend's own .env; the connection string is never printed.
export const withDb = async (fn) => {
  const [{ default: mongoose }, { default: dotenv }, path, url] = await Promise.all([
    import('mongoose'), import('dotenv'), import('node:path'), import('node:url')
  ]);
  const backendDir = path.dirname(path.dirname(url.fileURLToPath(import.meta.url)));
  dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/catering_management');
  try {
    return await fn();
  } finally {
    await mongoose.disconnect();
  }
};

// Deletes every account the tests registered (emails ending in @test.local) and everything attached
// to them, straight from MongoDB, so test runs don't leave "Test Provider" rows in the admin pages.
export const cleanupTestData = async () => {
  const [{ default: User }, { Package, FoodItem }, { default: Order }, { default: Quotation }, { default: Review },
    { default: Message }, { default: InventoryItem }, { default: PackList }, { default: LoginLog },
    { default: Notification }] = await Promise.all([
    import('../models/User.js'), import('../models/Menu.js'), import('../models/Order.js'),
    import('../models/Quotation.js'), import('../models/Review.js'), import('../models/Message.js'),
    import('../models/InventoryItem.js'), import('../models/PackList.js'), import('../models/LoginLog.js'),
    import('../models/Notification.js')
  ]);

  return withDb(async () => {
    // Their sign-in history too, so test failures never count towards the sign-in limit on a later run
    await LoginLog.deleteMany({ email: /@test\.local$/i });
    const ids = (await User.find({ email: /@test\.local$/i }).select('_id').lean()).map(user => user._id);
    if (ids.length === 0) return { users: 0 };
    const byOwner = { $or: [{ providerId: { $in: ids } }, { userId: { $in: ids } }] };
    // Notifications about test quotes and orders, including ones sent to the seed customer
    const [quotationIds, orderIds] = await Promise.all([Quotation.distinct('_id', byOwner), Order.distinct('_id', byOwner)]);
    await Notification.deleteMany({ $or: [{ userId: { $in: ids } }, { refId: { $in: [...quotationIds, ...orderIds] } }] });
    // Transfer slips the tests uploaded
    const slips = await Order.find({ _id: { $in: orderIds }, 'transferSlip.url': { $type: 'string' } }).select('transferSlip').lean();
    await Promise.all(slips.map(({ transferSlip }) =>
      fs.promises.unlink(new URL(`..${transferSlip.url}`, import.meta.url)).catch(() => {})));
    await Promise.all([
      Package.deleteMany({ providerId: { $in: ids } }),
      FoodItem.deleteMany({ providerId: { $in: ids } }),
      InventoryItem.deleteMany({ providerId: { $in: ids } }),
      PackList.deleteMany({ providerId: { $in: ids } }),
      Order.deleteMany(byOwner),
      Quotation.deleteMany(byOwner),
      Review.deleteMany(byOwner),
      Message.deleteMany({ $or: [{ sender: { $in: ids } }, { receiver: { $in: ids } }] })
    ]);
    const { deletedCount } = await User.deleteMany({ _id: { $in: ids } });
    return { users: deletedCount };
  });
};

// Completing an order needs it paid and its event day reached. Quote requests can't be for the
// past, so tests move a placed order's event to yesterday and mark it paid.
export const readyToComplete = (orderId) => withDb(async () => {
  const { default: Order } = await import('../models/Order.js');
  await Order.updateOne({ _id: orderId }, { paymentStatus: 'paid', eventDate: new Date(Date.now() - 24 * 60 * 60 * 1000) });
});
