<template>
  <div class="filters">
    <UiInput
      :id="`${idPrefix}-location`"
      v-model.trim="local.location"
      label="Location"
      placeholder="City, state or caterer"
      @update:model-value="queue"
    />
    <UiInput
      :id="`${idPrefix}-guests`"
      v-model="local.guests"
      label="Number of guests"
      type="number"
      min="1"
      step="1"
      inputmode="numeric"
      placeholder="e.g. 200"
      @update:model-value="queue"
    />

    <fieldset class="filters__group">
      <legend class="filters__legend">Max price per guest</legend>
      <div class="filters__chips">
        <button
          v-for="option in priceOptions"
          :key="option.value"
          type="button"
          :class="['filters__chip', { 'is-on': local.maxPrice === option.value }]"
          :aria-pressed="local.maxPrice === option.value ? 'true' : 'false'"
          @click="pick('maxPrice', option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </fieldset>

    <fieldset class="filters__group">
      <legend class="filters__legend">Customer rating</legend>
      <div class="filters__chips">
        <button
          v-for="option in ratingOptions"
          :key="option.value"
          type="button"
          :class="['filters__chip', { 'is-on': local.minRating === option.value }]"
          :aria-pressed="local.minRating === option.value ? 'true' : 'false'"
          @click="pick('minRating', option.value)"
        >
          <span v-if="option.value" class="filters__star" aria-hidden="true">★</span>
          {{ option.label }}
        </button>
      </div>
    </fieldset>

    <UiButton v-if="hasAny" variant="ghost" size="sm" class="filters__clear" @click="$emit('clear')">
      Clear all filters
    </UiButton>
  </div>
</template>

<script>
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'

export default {
  name: 'CatererFilters',
  components: { UiButton, UiInput },
  props: {
    filters: { type: Object, required: true },
    idPrefix: { type: String, default: 'filters' }
  },
  emits: ['change', 'clear'],
  data() {
    return {
      local: { ...this.filters },
      timer: null,
      priceOptions: [
        { value: '15', label: 'RM 15' },
        { value: '25', label: 'RM 25' },
        { value: '40', label: 'RM 40' },
        { value: '', label: 'Any' }
      ],
      ratingOptions: [
        { value: '4.5', label: '4.5+' },
        { value: '4', label: '4.0+' },
        { value: '', label: 'Any' }
      ]
    }
  },
  computed: {
    hasAny() {
      return ['location', 'guests', 'maxPrice', 'minRating'].some(key => this.filters[key])
    }
  },
  watch: {
    filters(value) {
      this.local = { ...value }
    }
  },
  beforeUnmount() {
    clearTimeout(this.timer)
  },
  methods: {
    // Typing waits a moment before updating the results and the URL.
    queue() {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.$emit('change', { ...this.local }), 300)
    },
    pick(key, value) {
      this.local[key] = value
      clearTimeout(this.timer)
      this.$emit('change', { ...this.local })
    }
  }
}
</script>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.filters__group {
  margin: 0;
  padding: 0;
  border: none;
}

.filters__legend {
  margin-bottom: 8px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.filters__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filters__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 6px 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-pill);
  background: var(--cf-white);
  color: var(--cf-text);
  font-family: var(--cf-font);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.filters__chip:hover {
  border-color: var(--cf-green-600);
}

.filters__chip.is-on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
}

.filters__chip:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.filters__star {
  color: var(--cf-amber);
}

.filters__clear {
  align-self: flex-start;
  padding-left: 0;
}
</style>
