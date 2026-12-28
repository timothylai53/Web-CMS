<template>
  <div class="ui-tabs" role="tablist" :aria-label="label">
    <button
      v-for="(tab, index) in tabs"
      :key="tab.value"
      ref="tab"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.value ? 'true' : 'false'"
      :tabindex="modelValue === tab.value ? 0 : -1"
      :class="['ui-tabs__tab', { 'is-active': modelValue === tab.value }]"
      @click="$emit('update:modelValue', tab.value)"
      @keydown="onKeydown($event, index)"
    >
      {{ tab.label }}
      <span v-if="tab.count !== undefined" class="ui-tabs__count">{{ tab.count }}</span>
    </button>
  </div>
</template>

<script>
export default {
  name: 'UiTabs',
  props: {
    tabs: { type: Array, required: true },
    modelValue: { type: [String, Number], default: '' },
    label: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  methods: {
    // Left/Right/Home/End move between tabs, as screen-reader users expect from a tablist.
    onKeydown(event, index) {
      const last = this.tabs.length - 1
      const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key]
      if (next === undefined) return
      event.preventDefault()
      this.$emit('update:modelValue', this.tabs[next].value)
      this.$nextTick(() => this.$refs.tab?.[next]?.focus())
    }
  }
}
</script>

<style scoped>
.ui-tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  border-bottom: 1px solid var(--cf-border);
  scrollbar-width: none;
}

.ui-tabs::-webkit-scrollbar {
  display: none;
}

.ui-tabs__tab {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--cf-text);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.ui-tabs__tab:hover {
  color: var(--cf-ink);
}

.ui-tabs__tab.is-active {
  border-bottom-color: var(--cf-green-600);
  color: var(--cf-green-700);
}

.ui-tabs__tab:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.ui-tabs__count {
  min-width: 22px;
  padding: 1px 7px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-surface);
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  text-align: center;
}

.ui-tabs__tab.is-active .ui-tabs__count {
  background: var(--cf-green-100);
  color: var(--cf-green-700);
}
</style>
