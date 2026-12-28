<template>
  <div v-if="input" class="ui-rating ui-rating--input" role="radiogroup" :aria-label="label">
    <button
      v-for="star in 5"
      :key="star"
      type="button"
      role="radio"
      :class="['ui-rating__star-btn', { 'is-on': star <= (hovered || modelValue || 0) }]"
      :aria-checked="modelValue === star ? 'true' : 'false'"
      :aria-label="`${star} star${star > 1 ? 's' : ''}`"
      @click="$emit('update:modelValue', star)"
      @mouseenter="hovered = star"
      @mouseleave="hovered = 0"
    >
      <UiIcon name="star" :size="28" />
    </button>
  </div>
  <span v-else-if="value === null || value === undefined" class="ui-rating ui-rating--new">New</span>
  <span v-else class="ui-rating" :aria-label="`Rated ${displayValue} out of 5${count ? ` from ${count} reviews` : ''}`">
    <span class="ui-rating__star" aria-hidden="true">★</span>
    <span class="ui-rating__value">{{ displayValue }}</span>
    <span v-if="count !== null && count !== undefined" class="ui-rating__count">({{ count }})</span>
  </span>
</template>

<script>
import UiIcon from './UiIcon.vue'

export default {
  name: 'UiRating',
  components: { UiIcon },
  props: {
    value: { type: Number, default: null },
    count: { type: Number, default: null },
    input: { type: Boolean, default: false },
    modelValue: { type: Number, default: 0 },
    label: { type: String, default: 'Rating' }
  },
  emits: ['update:modelValue'],
  data() {
    return { hovered: 0 }
  },
  computed: {
    displayValue() {
      return Number(this.value).toFixed(1)
    }
  }
}
</script>

<style scoped>
.ui-rating {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--cf-text-sm);
  font-weight: 700;
  color: var(--cf-ink);
  white-space: nowrap;
}

.ui-rating__star {
  color: var(--cf-amber);
}

.ui-rating__count {
  color: var(--cf-muted);
  font-weight: 500;
}

.ui-rating--new {
  padding: 2px 10px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-green-100);
  color: var(--cf-green-700);
  font-size: var(--cf-text-xs);
}

.ui-rating--input {
  gap: 2px;
}

.ui-rating__star-btn {
  display: inline-flex;
  padding: 4px;
  border: none;
  border-radius: var(--cf-radius-sm);
  background: transparent;
  color: #cbd5e1;
  cursor: pointer;
  transition: color 0.12s ease, transform 0.12s ease;
}

.ui-rating__star-btn.is-on {
  color: var(--cf-amber);
}

.ui-rating__star-btn.is-on :deep(path) {
  fill: currentColor;
}

.ui-rating__star-btn:hover {
  transform: scale(1.08);
}

.ui-rating__star-btn:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}
</style>
