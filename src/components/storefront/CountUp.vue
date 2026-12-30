<template>
  <span ref="root" class="count-up">
    <span aria-hidden="true">{{ format(shown) }}</span>
    <span class="cf-sr-only">{{ format(value) }}</span>
  </span>
</template>

<script>
import { COUNT_UP_MS, countUpValue, prefersReducedMotion } from '@/utils/motion.js'

// A number that counts up from zero the first time it scrolls into view
export default {
  name: 'CountUp',
  props: {
    value: { type: Number, default: 0 }
  },
  data() {
    return { shown: 0 }
  },
  watch: {
    value() {
      if (this.done) this.shown = this.value
    }
  },
  mounted() {
    if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) {
      this.finish()
      return
    }
    this.observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      this.observer.disconnect()
      this.run()
    })
    this.observer.observe(this.$refs.root)
  },
  beforeUnmount() {
    this.observer?.disconnect()
    cancelAnimationFrame(this.frame)
    clearTimeout(this.fallback)
  },
  methods: {
    format(number) {
      return Number(number || 0).toLocaleString('en-US')
    },
    finish() {
      this.shown = this.value
      this.done = true
    },
    run() {
      const start = performance.now()
      const step = now => {
        const elapsed = now - start
        this.shown = countUpValue(this.value, elapsed)
        if (elapsed < COUNT_UP_MS) this.frame = requestAnimationFrame(step)
        else this.finish()
      }
      this.frame = requestAnimationFrame(step)
      // Frames pause in background tabs; land on the real number regardless
      this.fallback = setTimeout(() => this.finish(), COUNT_UP_MS + 400)
    }
  }
}
</script>

<style scoped>
.count-up {
  font-variant-numeric: tabular-nums;
}
</style>
