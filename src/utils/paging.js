// Long lists are shown a page at a time, with a "Show more" button under them

export const firstPage = (list, shown) => (list || []).slice(0, shown)

export function showMoreLabel(total, shown, step) {
  const left = total - shown
  if (left <= 0) return ''
  return left > step ? `Show ${step} more (${left} left)` : `Show ${left} more`
}
