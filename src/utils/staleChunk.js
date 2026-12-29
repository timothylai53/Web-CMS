// Pages load on demand (see router/routes.js). After a new release, a tab that was already
// open asks for page files that no longer exist; each browser words that failure differently.
const STALE_CHUNK_MESSAGES = [
  'Failed to fetch dynamically imported module', // Chrome, Edge
  'error loading dynamically imported module', // Firefox
  'Importing a module script failed', // Safari
  'Unable to preload CSS' // Vite, for the page's stylesheet
]

export function isStaleChunkError(error) {
  const message = String(error?.message || '')
  return STALE_CHUNK_MESSAGES.some(text => message.includes(text))
}
