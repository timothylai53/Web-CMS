<template>
  <component :is="tag" :class="['ui-card', { 'ui-card--padded': padding, 'ui-card--hover': hover }]">
    <slot />
  </component>
</template>

<script>
export default {
  name: 'UiCard',
  props: {
    padding: { type: Boolean, default: true },
    hover: { type: Boolean, default: false },
    tag: { type: String, default: 'div' }
  }
}
</script>

<style scoped>
.ui-card {
  background: var(--cf-white);
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  box-shadow: var(--cf-shadow-sm);
  overflow: hidden;
}

.ui-card--padded {
  padding: 24px;
}

@media (max-width: 480px) {
  .ui-card--padded {
    padding: 16px;
  }
}

.ui-card--hover {
  transition: box-shadow 0.2s var(--cf-ease), transform 0.2s var(--cf-ease), border-color 0.2s var(--cf-ease);
}

.ui-card--hover:hover {
  border-color: #d1fae5;
  box-shadow: var(--cf-shadow-md);
  transform: translateY(-2px);
}
</style>
