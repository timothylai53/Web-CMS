// Which days a caterer can take a booking. Days are 'YYYY-MM-DD' strings in Malaysia time (UTC+8),
// so a date picked in the browser (sent as midnight UTC) and a stored order land on the same day.

const OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_EVENTS_LIMIT = 50;

export const dayKey = (date) => new Date(new Date(date).getTime() + OFFSET_MS).toISOString().slice(0, 10);

export const dayRange = (day) => {
  const start = new Date(Date.parse(`${day}T00:00:00Z`) - OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
};

export const addDays = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

// '2027-03-13' -> '13 Mar 2027'
// Spelled out by hand: newer locale data writes September as "Sept"
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const formatDay = (day) => {
  const [year, month, date] = day.split('-').map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
};

export const isRealDay = (value) => typeof value === 'string' && DAY_PATTERN.test(value)
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

// null when the day can be booked, otherwise why not: 'notice', 'blocked' or 'full'.
// Notice is only checked for new requests: a quote the caterer already priced can still be accepted.
export const dateProblem = ({ day, today, leadTimeDays, blockedDates, maxEventsPerDay, booked, checkNotice = true }) => {
  if (checkNotice && day < addDays(today, Number(leadTimeDays) || 0)) return 'notice';
  if ((blockedDates || []).includes(day)) return 'blocked';
  if (maxEventsPerDay && booked >= maxEventsPerDay) return 'full';
  return null;
};

export const cleanBlockedDates = (dates, today) => {
  if (!Array.isArray(dates)) return { error: 'Blocked dates must be a list of dates' };
  const bad = dates.find(date => !isRealDay(date));
  if (bad !== undefined) return { error: `${bad} is not a valid date (use YYYY-MM-DD)` };
  return { dates: [...new Set(dates)].filter(date => date >= today).sort() };
};

export const cleanMaxEventsPerDay = (value) => {
  if (value === null || value === undefined || value === '') return { value: null };
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > MAX_EVENTS_LIMIT) {
    return { error: `Events per day must be a whole number between 1 and ${MAX_EVENTS_LIMIT}, or empty for no limit` };
  }
  return { value: number };
};
