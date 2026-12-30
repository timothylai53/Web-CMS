import Order from '../models/Order.js';
import Quotation from '../models/Quotation.js';
import User from '../models/User.js';
import { notify, money, eventDay } from './notifications.js';
import { dayKey, dayRange } from '../utils/availability.js';
import { staleOrderAction, staleQuoteAction, AUTO_COMPLETE_DAYS } from '../utils/housekeeping.js';

// The hourly tidy-up: old quote requests expire, orders never confirmed by their event day are
// cancelled, and caterers are reminded (then, for paid orders, helped) to mark events completed.
// Every change is conditional on the record not having moved since it was read, so it is safe to
// run while people use the site, and running it twice changes nothing the second time.

const HOUR = 60 * 60 * 1000;

const catererNames = async (ids) => {
  const users = await User.find({ _id: { $in: ids } }).select('businessName').lean();
  return new Map(users.map(user => [String(user._id), user.businessName || 'The caterer']));
};

async function expireQuotes(scope, now, names) {
  let count = 0;
  const quotes = await Quotation.find({ ...scope, status: { $in: ['pending', 'reviewed'] }, eventDate: { $lt: dayRange(dayKey(now)).start } });
  for (const quote of quotes) {
    if (staleQuoteAction(quote, now) !== 'expire') continue;
    const updated = await Quotation.findOneAndUpdate({ _id: quote._id, status: quote.status }, { status: 'expired', updatedAt: now }, { new: true });
    if (!updated) continue;
    count += 1;
    await notify(updated.userId, {
      type: 'quote-expired',
      title: 'Your quote request expired',
      body: `${names.get(String(updated.providerId)) || 'The caterer'} didn't send a price before ${eventDay(updated.eventDate)}. You can request a new quote any time.`,
      link: '/quotations',
      refId: updated._id
    });
  }
  return count;
}

async function cancelUnconfirmed(order, catererName) {
  const refund = order.paymentStatus === 'paid';
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: 'pending', paymentStatus: order.paymentStatus },
    {
      status: 'cancelled',
      cancelledBy: 'system',
      cancellationReason: 'The event date passed before the order was confirmed.',
      cancelledAt: new Date(),
      cancellationRequest: null,
      ...(refund ? { paymentStatus: 'refund_pending' } : {})
    },
    { new: true }
  );
  if (!updated) return false;
  const refundNote = refund ? ` A refund of ${money(updated.totalAmount)} is due.` : '';
  await notify(updated.userId, {
    type: 'order-cancelled',
    title: `Order ${updated.orderNumber} was cancelled`,
    body: `${catererName} didn't confirm it before the event on ${eventDay(updated.eventDate)}.${refund ? ` They owe you a refund of ${money(updated.totalAmount)}.` : ''}`,
    link: '/orders',
    refId: updated._id
  });
  await notify(updated.providerId, {
    type: 'order-cancelled',
    title: `Order ${updated.orderNumber} was cancelled automatically`,
    body: `It was never confirmed before the event on ${eventDay(updated.eventDate)}.${refundNote}`,
    link: '/provider/orders',
    refId: updated._id
  });
  return true;
}

async function remindToComplete(order, now) {
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status, completionReminderAt: null },
    { completionReminderAt: now },
    { new: true }
  );
  if (!updated) return false;
  const paid = updated.paymentStatus === 'paid';
  await notify(updated.providerId, {
    type: 'complete-reminder',
    title: `Mark ${updated.orderNumber} completed`,
    body: paid
      ? `The event on ${eventDay(updated.eventDate)} is over. Mark it completed so ${updated.customerName} can review it. If you don't, it is completed for you after ${AUTO_COMPLETE_DAYS} days.`
      : `The event on ${eventDay(updated.eventDate)} is over, but its payment isn't marked as received. Mark the payment once it arrives, then complete the order.`,
    link: '/provider/orders?tab=active',
    refId: updated._id
  });
  return true;
}

async function completeForCaterer(order, catererName) {
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status, paymentStatus: 'paid', cancellationRequest: null },
    { status: 'completed', deliveryStatus: 'delivered' },
    { new: true }
  );
  if (!updated) return false;
  await notify(updated.userId, {
    type: 'order-completed',
    title: `How was your event with ${catererName}?`,
    body: `Order ${updated.orderNumber} is completed. Leave a review to help other customers choose.`,
    link: '/orders',
    refId: updated._id
  });
  await notify(updated.providerId, {
    type: 'order-completed',
    title: `${updated.orderNumber} was marked completed`,
    body: `It was completed for you ${AUTO_COMPLETE_DAYS} days after the event on ${eventDay(updated.eventDate)}.`,
    link: '/provider/orders?tab=completed',
    refId: updated._id
  });
  return true;
}

// `providerIds` limits the run to some caterers (used by the tests)
export async function runHousekeeping({ providerIds, now = new Date() } = {}) {
  const scope = providerIds ? { providerId: { $in: providerIds } } : {};
  const summary = { quotesExpired: 0, ordersCancelled: 0, reminders: 0, ordersCompleted: 0 };

  const orders = await Order.find({
    ...scope,
    status: { $in: ['pending', 'confirmed', 'preparing'] },
    eventDate: { $lt: dayRange(dayKey(now)).start }
  });
  const quoteProviders = await Quotation.distinct('providerId', { ...scope, status: { $in: ['pending', 'reviewed'] } });
  const names = await catererNames([...new Set([...orders.map(o => String(o.providerId)), ...quoteProviders.map(String)])]);

  summary.quotesExpired = await expireQuotes(scope, now, names);
  for (const order of orders) {
    const name = names.get(String(order.providerId)) || 'The caterer';
    const action = staleOrderAction(order, now);
    if (action === 'cancel' && await cancelUnconfirmed(order, name)) summary.ordersCancelled += 1;
    if (action === 'remind' && await remindToComplete(order, now)) summary.reminders += 1;
    if (action === 'complete' && await completeForCaterer(order, name)) summary.ordersCompleted += 1;
  }
  return summary;
}

// Runs a minute after start-up, then every hour. Errors are logged and the next run tries again.
export function scheduleHousekeeping() {
  const run = async () => {
    try {
      const summary = await runHousekeeping();
      if (Object.values(summary).some(Boolean)) console.log('🧹 Tidy-up:', summary);
    } catch (error) {
      console.error('Tidy-up failed:', error.message);
    }
  };
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, HOUR).unref();
}
