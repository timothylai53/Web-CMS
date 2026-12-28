// Remembers whether the seller collapsed the portal sidebar to icons (per browser).
// Storage can be missing or throw (private mode, blocked site data), so both helpers never fail.
export const NAV_COLLAPSED_KEY = 'cf-portal-nav-collapsed'

export function readNavCollapsed(storage) {
  try {
    return storage?.getItem(NAV_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

export function saveNavCollapsed(storage, collapsed) {
  try {
    storage?.setItem(NAV_COLLAPSED_KEY, collapsed ? '1' : '0')
  } catch {
    // Not remembered this time; the sidebar still works
  }
}

// Reading window.localStorage itself can throw (SecurityError) when site data is blocked
export function browserStorage() {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}
