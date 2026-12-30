import { dayKey, addDays } from './availability.js';

// What the hourly tidy-up does with records whose event day has passed. Kept free of the database
// so each decision can be tested on its own; services/housekeeping.js applies them.

// A paid order the caterer never marked completed is completed this many days after the event,
// so the customer can review it
export const AUTO_COMPLETE_DAYS = 7;

const OPEN_AFTER_CONFIRMING = ['confirmed', 'preparing'];

// 'cancel' | 'complete' | 'remind' | null
export function staleOrderAction(order, now = new Date()) {
  const today = dayKey(now);
  const eventDay = dayKey(order.eventDate);
  if (today <= eventDay) return null;
  // Never confirmed, and the event has been and gone
  if (order.status === 'pending') return 'cancel';
  if (!OPEN_AFTER_CONFIRMING.includes(order.status)) return null;
  if (order.paymentStatus === 'paid' && !order.cancellationRequest && today >= addDays(eventDay, AUTO_COMPLETE_DAYS)) {
    return 'complete';
  }
  return order.completionReminderAt ? null : 'remind';
}

// 'expire' | null: a request the caterer never priced before the event day
export function staleQuoteAction(quotation, now = new Date()) {
  if (!['pending', 'reviewed'].includes(quotation.status)) return null;
  return dayKey(now) > dayKey(quotation.eventDate) ? 'expire' : null;
}
