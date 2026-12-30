// Small helpers behind the storefront's animations (v-reveal, CountUp, the hero's rotating word).
// Everything checks prefersReducedMotion first and shows the finished state instead.

export const COUNT_UP_MS = 1200

const easeOutCubic = t => 1 - Math.pow(1 - t, 3)

// The number to show `elapsed` ms into counting up to `target`
export function countUpValue(target, elapsed, duration = COUNT_UP_MS) {
  const end = Number(target) || 0
  const progress = Math.min(1, Math.max(0, elapsed / duration))
  return progress === 1 ? end : Math.round(end * easeOutCubic(progress))
}

// Cards in a row appear one after another, but never wait long
export const staggerDelay = (index, step = 80, max = 400) => Math.min(index * step, max)

export const nextWord = (index, words) => (index + 1) % words.length

export function prefersReducedMotion(win = typeof window === 'undefined' ? undefined : window) {
  if (!win || typeof win.matchMedia !== 'function') return false
  return win.matchMedia('(prefers-reduced-motion: reduce)').matches
}
