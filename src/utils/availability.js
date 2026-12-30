import { formatDate } from './format.js'

// The caterer's calendar comes from GET /caterers/:id/availability:
// { earliestDate: 'YYYY-MM-DD', unavailable: [{ date, reason: 'blocked' | 'full' }] }.
// The server checks the same rules again when the request is sent.

const REASONS = { full: 'Fully booked', blocked: 'Closed' }

const pad = number => String(number).padStart(2, '0')

// A calendar day as 'YYYY-MM-DD' in the browser's time zone
export const dayKeyOf = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

// Why the caterer can't take an event on this 'YYYY-MM-DD' date, or '' when they can
export function dateIssue(day, calendar, catererName = 'This caterer') {
  if (!day || !calendar) return ''
  if (calendar.earliestDate && day < calendar.earliestDate) {
    return `${catererName} needs more notice. The earliest date you can book is ${formatDate(calendar.earliestDate)}.`
  }
  const closed = (calendar.unavailable || []).find(d => d.date === day)
  if (closed?.reason === 'full') return `${catererName} is fully booked on ${formatDate(day)}. Please choose another date.`
  if (closed) return `${catererName} isn't taking bookings on ${formatDate(day)}. Please choose another date.`
  return ''
}

// The next few days that can't be booked, for a hint under the date field
export function closedDays(calendar, limit = 6) {
  return (calendar?.unavailable || []).slice(0, limit).map(({ date, reason }) => ({
    date,
    label: formatDate(date),
    reason: REASONS[reason] || 'Unavailable'
  }))
}
