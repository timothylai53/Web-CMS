<template>
  <span
    :class="['ui-avatar', `ui-avatar--${shape}`]"
    :style="{ width: px, height: px, fontSize: fontPx, background: showImage ? '#f1f5f9' : color }"
  >
    <img
      v-if="showImage"
      :src="src"
      :alt="alt || name"
      loading="lazy"
      @error="failed = true"
    />
    <span v-else class="ui-avatar__initials" role="img" :aria-label="alt || name">{{ letters }}</span>
  </span>
</template>

<script>
import { initials } from '@/utils/format.js'

// Soft, readable tints; dark text on each passes WCAG AA.
const PALETTE = [
  ['#dcfce7', '#166534'],
  ['#dbeafe', '#1e40af'],
  ['#fef3c7', '#92400e'],
  ['#fce7f3', '#9d174d'],
  ['#ede9fe', '#5b21b6'],
  ['#ffedd5', '#9a3412'],
  ['#ccfbf1', '#115e59']
]

export default {
  name: 'UiAvatar',
  props: {
    src: { type: String, default: '' },
    name: { type: String, default: '' },
    alt: { type: String, default: '' },
    size: { type: [Number, String], default: 48 },
    shape: { type: String, default: 'circle' }
  },
  data() {
    return { failed: false }
  },
  computed: {
    showImage() {
      return Boolean(this.src) && !this.failed
    },
    letters() {
      return initials(this.name)
    },
    px() {
      return `${Number(this.size)}px`
    },
    fontPx() {
      return `${Math.max(12, Math.round(Number(this.size) * 0.38))}px`
    },
    tint() {
      let hash = 0
      for (const char of String(this.name)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
      return PALETTE[hash % PALETTE.length]
    },
    color() {
      return this.tint[0]
    }
  },
  watch: {
    src() {
      this.failed = false
    }
  }
}
</script>

<style scoped>
.ui-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  font-family: var(--cf-font);
  font-weight: 800;
}

.ui-avatar--circle { border-radius: 50%; }
.ui-avatar--rounded { border-radius: var(--cf-radius); }

.ui-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ui-avatar__initials {
  color: v-bind('tint[1]');
  letter-spacing: 0.02em;
}
</style>
