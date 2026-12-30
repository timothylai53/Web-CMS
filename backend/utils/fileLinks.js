// Private uploads (transfer slips, quote PDFs, chat files) open only from a signed link that
// expires. The API signs these paths in every answer it sends, so whoever can see the order, quote
// or conversation gets a working link, and a bare or forwarded-after-expiry link does not open.
// Package and dish photos stay public.

import crypto from 'crypto';

export const PRIVATE_FOLDERS = ['slips', 'quotations', 'chat'];
export const PUBLIC_FOLDERS = ['foods', 'packages'];
export const LINK_LIFETIME_MS = 12 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const PRIVATE_PATH = new RegExp(`^/uploads/(?:${PRIVATE_FOLDERS.join('|')})/[\\w.-]+$`);

const secretOf = secret => secret || process.env.FILE_LINK_SECRET || process.env.JWT_SECRET || '';
const signatureOf = (path, expires, secret) =>
  crypto.createHmac('sha256', secretOf(secret)).update(`${path}:${expires}`).digest('hex');

export const isPrivateUpload = path => typeof path === 'string' && PRIVATE_PATH.test(path);

// The expiry is rounded up to the hour, so the same file gets the same link for a while
export function signFileLink(path, { secret, now = Date.now() } = {}) {
  const expires = Math.ceil((now + LINK_LIFETIME_MS) / HOUR) * (HOUR / 1000);
  return `${path}?expires=${expires}&sig=${signatureOf(path, expires, secret)}`;
}

export function checkFileLink(path, expires, sig, { secret, now = Date.now() } = {}) {
  if (!/^\d+$/.test(String(expires ?? '')) || typeof sig !== 'string' || sig.length !== 64) return false;
  if (Number(expires) * 1000 < now) return false;
  const expected = Buffer.from(signatureOf(path, expires, secret), 'hex');
  const given = Buffer.from(sig, 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

// For app.set('json replacer'): signs private upload paths wherever they appear in an answer
export function signPrivateLinks(key, value) {
  return isPrivateUpload(value) ? signFileLink(value) : value;
}

// A link the app sends back (a quote's PDF) is stored as the plain path
export const withoutLinkSignature = value => (typeof value === 'string' ? value.split('?')[0] : value);

// Guards one private folder, mounted at /api/uploads/<folder>: the request must carry a valid
// signature for exactly this file
export const requireSignedLink = folder => (req, res, next) => {
  const path = `/uploads/${folder}${req.path}`;
  if (isPrivateUpload(path) && checkFileLink(path, req.query.expires, req.query.sig)) return next();
  res.status(403).type('text/plain').send("This link has expired or isn't valid. Go back to CaterFlow and open the file again.");
};
