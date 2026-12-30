import { dayKey, dayRange } from './availability.js';

// How long a customer has to accept a priced quote. Prices and the caterer's calendar change,
// so a quote can't be accepted months later; re-sending it restarts the clock.
export const QUOTE_VALID_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

// Seven days from now, but never past the start of the event day
export const quoteValidUntil = (now, eventDate) => {
  const sevenDays = new Date(new Date(now).getTime() + QUOTE_VALID_DAYS * DAY_MS);
  const eventDayStarts = dayRange(dayKey(eventDate)).start;
  return sevenDays < eventDayStarts ? sevenDays : eventDayStarts;
};

// Quotes priced before expiry existed have no validUntil and never expire
export const isQuoteExpired = (quotation, now = new Date()) =>
  Boolean(quotation.validUntil) && new Date(quotation.validUntil) < new Date(now);
