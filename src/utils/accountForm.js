// Form rules for the customer's My account page. Messages match the server's.

const PHONE_PATTERN = /^\+?[0-9\s\-()]{6,20}$/
const FIELDS = ['fullName', 'phone', 'address']

export function detailsFromUser(user) {
  return Object.fromEntries(FIELDS.map(field => [field, user?.[field] || '']))
}

export function profileErrors(form) {
  const errors = {}
  const fullName = String(form.fullName || '').trim()
  const phone = String(form.phone || '').trim()
  if (!fullName) errors.fullName = 'Enter your full name'
  else if (fullName.length > 100) errors.fullName = 'Full name must be 100 characters or fewer'
  if (phone && !PHONE_PATTERN.test(phone)) errors.phone = 'Enter a valid phone number'
  if (String(form.address || '').trim().length > 300) errors.address = 'Address must be 300 characters or fewer'
  return errors
}

export function profileChanged(saved, form) {
  return FIELDS.some(field => String(saved[field] || '').trim() !== String(form[field] || '').trim())
}

export function passwordErrors({ current, next, confirm }) {
  const errors = {}
  if (!current) errors.current = 'Enter your current password'
  if (!next || next.length < 6) errors.next = 'Use at least 6 characters'
  else if (next === current) errors.next = 'Choose a password different from your current one'
  else if (next !== confirm) errors.confirm = "Passwords don't match"
  return errors
}
