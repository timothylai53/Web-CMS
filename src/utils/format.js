const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// 'RM 1,234.00'; missing or non-numeric values show a dash instead of NaN.
export function formatRM(value) {
  if (value === null || value === undefined || value === '') return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return 'RM ' + number.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// '20 Sep 2027'. Date-only strings are read as local dates so they never shift a day.
export function formatDate(value) {
  if (value === null || value === undefined || value === '') return '—'
  let date
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    date = new Date(year, month - 1, day)
  } else {
    date = new Date(value)
  }
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

// Up to two capital letters for avatar placeholders.
export function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  return words.slice(0, 2).map(word => word[0].toUpperCase()).join('')
}

// 'Just now', '5 min ago', '3 h ago', 'Yesterday', '4 days ago', then the date
export function timeAgo(value, now = new Date()) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const minutes = Math.floor((now - date) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return formatDate(date)
}
