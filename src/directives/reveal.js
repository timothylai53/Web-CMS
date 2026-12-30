import { prefersReducedMotion } from '@/utils/motion.js'

// v-reveal / v-reveal="160": the element fades up the first time it scrolls into view, after the
// given delay in ms. Without IntersectionObserver, or with reduced motion, it is simply shown.

export default {
  mounted(el, { value }) {
    if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) return
    el.classList.add('reveal')
    if (value) el.style.transitionDelay = `${value}ms`
    el._revealObserver = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      el.classList.add('reveal--in')
      el._revealObserver.disconnect()
      // Hover effects shouldn't wait for the entrance delay
      el.addEventListener('transitionend', () => { el.style.transitionDelay = '' }, { once: true })
    }, { rootMargin: '0px 0px -8% 0px' })
    el._revealObserver.observe(el)
  },
  unmounted(el) {
    el._revealObserver?.disconnect()
  }
}
