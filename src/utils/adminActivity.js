// Display helpers for the admin's platform activity and caterer directory.
import { formatDate } from './format.js'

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

// Short money for chart labels: 'RM 950', 'RM 28.0k', 'RM 1.3m'
export function compactRM(value) {
  const amount = Number(value) || 0
  if (amount >= 1e6) return `RM ${(amount / 1e6).toFixed(1)}m`
  if (amount >= 1000) return `RM ${(amount / 1000).toFixed(1)}k`
  return `RM ${Math.round(amount)}`
}

// "Just now", "25 min ago", "5 h ago", then the date
export function timeAgo(value, now = new Date()) {
  const minutes = Math.floor((now.getTime() - new Date(value).getTime()) / 60000)
  if (Number.isNaN(minutes)) return ''
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h ago`
  return formatDate(value)
}

export function ratingText(rating) {
  return rating == null ? 'No ratings yet' : Number(rating).toFixed(1)
}
