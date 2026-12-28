// Display helpers for the admin's platform activity and caterer directory.

export const RANGES = [
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '12m', label: 'Last 12 months' }
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Bar heights as a percent of the busiest month (0 when every month is empty)
export function barHeights(monthly) {
  const values = (monthly || []).map(entry => Number(entry?.paidValue) || 0)
  const max = Math.max(0, ...values)
  return values.map(value => (max ? Math.round((value / max) * 100) : 0))
}

// '2026-12' -> 'Dec'
export function monthLabel(month) {
  return MONTHS[Number(String(month).split('-')[1]) - 1] || ''
}

export function ratingText(rating) {
  return rating == null ? 'No ratings yet' : Number(rating).toFixed(1)
}
