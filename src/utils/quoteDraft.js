// Keeps a half-filled quote request across the login hand-off. Storage can be
// missing or blocked (private windows), so every call fails quietly.
const keyFor = packageId => `caterflow.quoteDraft.${packageId}`
const defaultStorage = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage)

export function saveQuoteDraft(packageId, draft, storage = defaultStorage()) {
  try {
    storage?.setItem(keyFor(packageId), JSON.stringify(draft))
  } catch {
    // ignore: the form still works without a saved draft
  }
}

export function loadQuoteDraft(packageId, storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(keyFor(packageId))
    if (!raw) return null
    const draft = JSON.parse(raw)
    return draft && typeof draft === 'object' && !Array.isArray(draft) ? draft : null
  } catch {
    return null
  }
}

export function clearQuoteDraft(packageId, storage = defaultStorage()) {
  try {
    storage?.removeItem(keyFor(packageId))
  } catch {
    // ignore
  }
}
