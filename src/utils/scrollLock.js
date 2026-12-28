// Stops the page behind dialogs and drawers from scrolling. Counted, so a dialog opened on top of
// another (a confirm over a details modal) doesn't unlock the page when it closes first.
const counts = new WeakMap()
const defaultTarget = () => (typeof document === 'undefined' ? null : document.body)

export function lockScroll(target = defaultTarget()) {
  if (!target) return
  const count = (counts.get(target) || 0) + 1
  counts.set(target, count)
  target.style.overflow = 'hidden'
}

export function unlockScroll(target = defaultTarget()) {
  if (!target) return
  const count = Math.max(0, (counts.get(target) || 0) - 1)
  counts.set(target, count)
  if (count === 0) target.style.overflow = ''
}
