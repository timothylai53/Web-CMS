import { dayKey, dayRange, formatDay } from './availability.js';

// The rules for moving an order and its payment along. Kept free of the database so each
// decision can be tested on its own; the routes in routes/order.js apply them.

export const ONLINE_METHODS = ['card', 'fpx', 'grabpay'];
export const FINAL_STATUSES = ['completed', 'cancelled'];
export const PAY_WITHIN_HOURS = 48;

const PAYMENT_LABELS = {
  pending: 'unpaid',
  pending_verification: 'a transfer to check',
  paid: 'paid',
  refund_pending: 'a refund due',
  refunded: 'refunded'
};

// What a caterer may change a payment to by hand. Refunds are marked through the refund step,
// and a paid order only stops being paid by cancelling it (which makes the refund due).
const MOVES_WHILE_OPEN = {
  pending: ['paid'],
  pending_verification: ['paid', 'pending']
};
const MOVES_WHEN_CANCELLED = {
  pending_verification: ['refund_pending', 'pending']
};

export function paymentMoveProblem(order, next) {
  const from = order.paymentStatus;
  if (next === from) return null;
  if (from === 'paid' && ['pending', 'pending_verification'].includes(next)) {
    return "A paid order can't be marked unpaid. To return the money, cancel the order and then send the refund.";
  }
  const moves = (order.status === 'cancelled' ? MOVES_WHEN_CANCELLED : MOVES_WHILE_OPEN)[from] || [];
  if (moves.includes(next)) return null;
  const label = PAYMENT_LABELS[next] || next;
  return `A payment that is ${PAYMENT_LABELS[from] || from} can't be marked ${label}.`;
}

export function statusMoveProblem(order, next, now = new Date()) {
  if (next === order.status) return null;
  if (FINAL_STATUSES.includes(order.status)) {
    return `This order is ${order.status}, so its status can't change.`;
  }
  if (next === 'completed') {
    if (order.paymentStatus !== 'paid') return 'Mark the payment as received before completing this order.';
    const eventDay = dayKey(order.eventDate);
    if (dayKey(now) < eventDay) return `You can mark this order completed from the event day (${formatDay(eventDay)}).`;
  }
  return null;
}

// A customer pays again for a quote that already has an order. Only an unpaid online attempt
// (a card declined, an FPX page closed) makes way for a new one; anything with money behind it stays.
export function existingOrderDecision(order, intentStatus) {
  const unpaidOnlineAttempt = order.status === 'pending' && order.paymentStatus === 'pending'
    && ONLINE_METHODS.includes(order.paymentMethod) && Boolean(order.paymentIntentId);
  if (!unpaidOnlineAttempt) return 'block';
  if (intentStatus === 'succeeded') return 'paid';
  if (intentStatus === 'processing') return 'block';
  return 'replace';
}

// Why a customer can't attach a transfer slip to this order, or null. A slip is for a bank
// transfer the caterer hasn't confirmed yet, including one they found no money for.
export function slipProblem(order) {
  if (order.paymentMethod !== 'manual_transfer') return 'Only bank transfer orders need a transfer slip.';
  if (order.status === 'cancelled') return "This order is cancelled, so there's nothing to pay.";
  if (!['pending', 'pending_verification'].includes(order.paymentStatus)) return 'This payment has already been checked by the caterer.';
  return null;
}

// When an accepted quote must be paid: 48 hours after accepting, or the start of the event day
// if that comes first. Quotes accepted before this rule have no acceptedAt and no deadline.
export function payBy(acceptedAt, eventDate) {
  if (!acceptedAt) return null;
  const deadline = new Date(new Date(acceptedAt).getTime() + PAY_WITHIN_HOURS * 60 * 60 * 1000);
  const eventDayStarts = dayRange(dayKey(eventDate)).start;
  return deadline < eventDayStarts ? deadline : eventDayStarts;
}
