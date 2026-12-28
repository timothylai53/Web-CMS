// Only same-site paths survive a ?redirect= round trip; anything else goes to the fallback.
export function safeRedirect(value, fallback = '/') {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//')) return fallback
  if (value.includes('\\') || value.includes('://')) return fallback
  return value
}
