// Shared helpers for the API tests.
// The tests call the running backend: start it with `npm start` (after `npm run seed`)
// and then run `npm test` in another terminal.

export const API = 'http://localhost:5000/api';

export const ACCOUNTS = {
  customer: ['customer@example.com', 'customer123'],
  provider: ['provider@catering.com', 'provider123'],
  admin: ['superadmin@catering.com', 'superadmin123']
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
