<template>
  <span class="ui-skeleton" aria-hidden="true" :style="{ height, width, borderRadius: radius }"></span>
</template>

<script>
export default {
  name: 'UiSkeleton',
  props: {
    height: { type: String, default: '16px' },
    width: { type: String, default: '100%' },
    radius: { type: String, default: '8px' }
  }
}
</script>

<style scoped>
.ui-skeleton {
  display: block;
  background: linear-gradient(90deg, #f1f5f9 0%, #e2e8f0 50%, #f1f5f9 100%);
  background-size: 200% 100%;
  animation: ui-skeleton-shimmer 1.4s ease-in-out infinite;
}

@keyframes ui-skeleton-shimmer {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}
</style>
