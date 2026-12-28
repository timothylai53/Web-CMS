<template>
  <div class="ui-empty" :role="tone === 'error' ? 'alert' : undefined">
    <div :class="['ui-empty__icon', `ui-empty__icon--${tone}`]">
      <UiIcon :name="icon" :size="28" />
    </div>
    <h3 class="ui-empty__title">{{ title }}</h3>
    <p v-if="message" class="ui-empty__message">{{ message }}</p>
    <div v-if="$slots.default" class="ui-empty__actions">
      <slot />
    </div>
  </div>
</template>

<script>
import UiIcon from './UiIcon.vue'

export default {
  name: 'UiEmptyState',
  components: { UiIcon },
  props: {
    icon: { type: String, default: 'search' },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    tone: { type: String, default: 'neutral' }
  }
}
</script>

<style scoped>
.ui-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 48px 24px;
  text-align: center;
  border: 1px dashed var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-surface);
}

.ui-empty__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  margin-bottom: 8px;
  border-radius: 50%;
}

.ui-empty__icon--neutral { background: var(--cf-green-100); color: var(--cf-green-700); }
.ui-empty__icon--error { background: #fee2e2; color: var(--cf-danger); }

.ui-empty__title {
  margin: 0;
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
  font-weight: 700;
}

.ui-empty__message {
  max-width: 420px;
  margin: 0;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.ui-empty__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 12px;
}
</style>
