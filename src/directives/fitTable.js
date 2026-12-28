// v-fit-table: put it on a .pp-table-card. The table turns into stacked cards
// (.pp-table-card--stacked) on phones and whenever its columns don't fit the space it has,
// e.g. on tablets or a laptop with the sidebar open, instead of scrolling sideways.

export const PHONE_QUERY = '(max-width: 767px)'
export const STACKED_CLASS = 'pp-table-card--stacked'

export function needsStacking({ isPhone, tableWidth, boxWidth }) {
  return isPhone || tableWidth > boxWidth + 1
}

function measure(el) {
  const isPhone = window.matchMedia(PHONE_QUERY).matches
  // Lay the table out as a table first so its natural width can be read;
  // the class goes back on in the same frame, so nothing flickers.
  el.classList.remove(STACKED_CLASS)
  const stack = needsStacking({ isPhone, tableWidth: el.scrollWidth, boxWidth: el.clientWidth })
  el.classList.toggle(STACKED_CLASS, stack)
}

export default {
  mounted(el) {
    if (typeof window === 'undefined' || !window.matchMedia) return
    measure(el)
    if (typeof ResizeObserver !== 'undefined') {
      let lastWidth = el.clientWidth
      // Only a change of width can change the answer; height changes come from stacking itself
      el._fitTableObserver = new ResizeObserver(() => {
        if (el.clientWidth === lastWidth) return
        lastWidth = el.clientWidth
        measure(el)
      })
      el._fitTableObserver.observe(el)
    }
  },
  // Rows or columns changed (new data, a filter): check again
  updated(el) {
    if (typeof window !== 'undefined' && window.matchMedia) measure(el)
  },
  unmounted(el) {
    el._fitTableObserver?.disconnect()
  }
}
