// Filtering and export helpers for the admin's Users and Sign-in activity pages.

export const ROLE_TABS = [
  { value: 'all', label: 'All' },
  { value: 'customer', label: 'Customers' },
  { value: 'cateringProvider', label: 'Caterers' }
]

export const SIGN_IN_TABS = [
  { value: 'all', label: 'All' },
  { value: 'failed', label: 'Failed' },
  { value: 'success', label: 'Successful' }
]

const ROLE_LABELS = { customer: 'Customer', cateringProvider: 'Caterer', superadmin: 'Admin' }

export function roleLabel(role) {
  return ROLE_LABELS[role] || role || '—'
}

const includes = (value, needle) => String(value || '').toLowerCase().includes(needle)

export function filterUsers(users, { role = 'all', search = '' } = {}) {
  const needle = search.trim().toLowerCase()
  return (users || []).filter(user =>
    (role === 'all' || user.role === role) &&
    (!needle || [user.fullName, user.username, user.email, user.businessName].some(value => includes(value, needle))))
}

export function filterSignIns(logs, { result = 'all', search = '' } = {}) {
  const needle = search.trim().toLowerCase()
  return (logs || []).filter(log =>
    (result === 'all' || (result === 'success') === Boolean(log.success)) &&
    (!needle || includes(log.email, needle)))
}

const CSV_COLUMNS = ['fullName', 'username', 'email', 'phone', 'role', 'businessName', 'approvalStatus', 'isActive', 'createdAt']

// Quote every cell; neutralise values that spreadsheet apps would run as formulas
function csvCell(value) {
  let text = value === undefined || value === null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function usersCsv(users) {
  const rows = (users || []).map(user => CSV_COLUMNS.map(column => csvCell(user[column])).join(','))
  return [CSV_COLUMNS.join(','), ...rows].join('\r\n')
}

export function csvFilename(date = new Date()) {
  return `users-${date.toISOString().slice(0, 10)}.csv`
}
