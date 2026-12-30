// Only same-site paths survive a ?redirect= round trip; anything else goes to the fallback.
export function safeRedirect(value, fallback = '/') {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//')) return fallback
  if (value.includes('\\') || value.includes('://')) return fallback
  return value
}

// A line for the sign-in and register pages when a visitor was sent there from a caterer or package
export function signInReason(redirect) {
  if (typeof redirect !== 'string') return ''
  return /^\/(caterers|packages)\/[^/]+/.test(redirect)
    ? 'Sign in or create a free account to see menus and prices and request a quote.'
    : ''
}
