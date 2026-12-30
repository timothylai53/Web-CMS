import Order from '../models/Order.js';
import { dayKey, dayRange, addDays, dateProblem, formatDay } from '../utils/availability.js';

// Only real orders take up a day; a cancelled one frees it again
const ACTIVE_ORDER = { status: { $ne: 'cancelled' } };
const CALENDAR_DAYS = 365;

export const AVAILABILITY_FIELDS = 'businessName leadTimeDays blockedDates maxEventsPerDay';

const leadTime = (provider) => Math.max(0, Number(provider.leadTimeDays) || 0);

/**
 * Why a caterer can't take an event on this date, as a sentence for the customer, or null.
 * `provider` needs AVAILABILITY_FIELDS. Notice is checked for new requests only.
 */
export const bookingDateProblem = async (provider, date, { checkNotice = true, now = new Date() } = {}) => {
  const day = dayKey(date);
  const today = dayKey(now);
  const { start, end } = dayRange(day);
  const booked = provider.maxEventsPerDay
    ? await Order.countDocuments({ providerId: provider._id, ...ACTIVE_ORDER, eventDate: { $gte: start, $lt: end } })
    : 0;

  const problem = dateProblem({
    day, today, booked, checkNotice,
    leadTimeDays: leadTime(provider),
    blockedDates: provider.blockedDates,
    maxEventsPerDay: provider.maxEventsPerDay
  });
  const name = provider.businessName || 'This caterer';
  const days = leadTime(provider);

  if (problem === 'notice') {
    return `${name} needs at least ${days} ${days === 1 ? "day's" : "days'"} notice. The earliest date you can book is ${formatDay(addDays(today, days))}.`;
  }
  if (problem === 'blocked') return `${name} isn't taking bookings on ${formatDay(day)}. Please choose another date.`;
  if (problem === 'full') return `${name} is fully booked on ${formatDay(day)}. Please choose another date.`;
  return null;
};

/**
 * What a customer sees when picking a date: the first day they can book and the days that are
 * closed or full over the next year. How many events a day takes stays private.
 */
export const publicCalendar = async (provider, now = new Date()) => {
  const today = dayKey(now);
  const last = addDays(today, CALENDAR_DAYS);
  const unavailable = (provider.blockedDates || [])
    .filter(day => day >= today && day <= last)
    .map(date => ({ date, reason: 'blocked' }));

  if (provider.maxEventsPerDay) {
    const busyDays = await Order.aggregate([
      { $match: { providerId: provider._id, ...ACTIVE_ORDER, eventDate: { $gte: dayRange(today).start, $lt: dayRange(last).end } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$eventDate', timezone: '+08:00' } }, count: { $sum: 1 } } },
      { $match: { count: { $gte: provider.maxEventsPerDay } } }
    ]);
    const blocked = new Set(provider.blockedDates || []);
    unavailable.push(...busyDays.filter(d => !blocked.has(d._id)).map(d => ({ date: d._id, reason: 'full' })));
  }

  unavailable.sort((a, b) => a.date.localeCompare(b.date));
  return { earliestDate: addDays(today, leadTime(provider)), unavailable };
};
