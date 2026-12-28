// Turns a stored image path into a URL the browser can load. Same rules as the old
// Menu page: absolute and data URLs pass through, uploads are served under /api.
export function resolveAssetUrl(path, apiUrl) {
  if (!path || typeof path !== 'string') return ''
  if (path.startsWith('http') || path.startsWith('data:')) return path
  const hostBase = String(apiUrl || '').replace(/\/api\/?$/, '')
  let normalizedPath = path.startsWith('/') ? path : `/${path}`
  if (normalizedPath.startsWith('/uploads/')) normalizedPath = `/api${normalizedPath}`
  return `${hostBase}${normalizedPath}`
}
