import LoginLog from '../models/LoginLog.js';

// Slows down password guessing, using the failed sign-ins already kept in LoginLog
// (so a lock survives a server restart). Five wrong tries on one account, or thirty
// from one IP address, within 15 minutes lock sign-in until the oldest of them is
// 15 minutes old. A successful sign-in clears the account's count.

const MINUTE = 60 * 1000;
export const SIGN_IN_LIMITS = { perAccount: 5, perAddress: 30, windowMs: 15 * MINUTE };
export const LOCKED_REASON = 'Too many attempts';
// Only real guesses count: not maintenance-mode refusals, and not attempts already refused by the lock
const COUNTED_REASONS = ['Unknown email', 'Wrong password'];

// failures: dates of failed sign-ins. Locked once `max` fall inside the window; the lock lifts
// when the max-th most recent one leaves it.
export const lockout = (failures, { now, max, windowMs }) => {
  const recent = failures
    .map(date => new Date(date).getTime())
    .filter(time => now - time < windowMs)
    .sort((a, b) => b - a);
  if (recent.length < max) return { locked: false, retryAfterMs: 0 };
  return { locked: true, retryAfterMs: recent[max - 1] + windowMs - now };
};

const failureTimes = async (match, since, max) => {
  const rows = await LoginLog.find({ ...match, success: false, reason: { $in: COUNTED_REASONS }, createdAt: { $gt: since } })
    .select('createdAt').sort({ createdAt: -1 }).limit(max).lean();
  return rows.map(row => row.createdAt);
};

export const checkSignInLimit = async ({ email, ip, now = Date.now() }) => {
  const { perAccount, perAddress, windowMs } = SIGN_IN_LIMITS;
  const windowStart = new Date(now - windowMs);

  const lastSuccess = await LoginLog.findOne({ email, success: true, createdAt: { $gt: windowStart } })
    .select('createdAt').sort({ createdAt: -1 }).lean();
  const accountSince = lastSuccess ? lastSuccess.createdAt : windowStart;

  const [accountFailures, addressFailures] = await Promise.all([
    failureTimes({ email }, accountSince, perAccount),
    ip ? failureTimes({ ip }, windowStart, perAddress) : []
  ]);
  const account = lockout(accountFailures, { now, max: perAccount, windowMs });
  const address = lockout(addressFailures, { now, max: perAddress, windowMs });
  return {
    locked: account.locked || address.locked,
    retryAfterMs: Math.max(account.retryAfterMs, address.retryAfterMs)
  };
};

export const lockedMessage = (retryAfterMs) => {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / MINUTE));
  return `Too many failed sign-ins. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
};
