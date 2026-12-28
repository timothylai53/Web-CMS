<template>
  <RouterLink
    v-if="to"
    :to="to"
    :class="classes"
    :aria-disabled="disabled || loading ? 'true' : undefined"
  >
    <slot />
  </RouterLink>
  <button
    v-else
    :type="type"
    :class="classes"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
  >
    <span v-if="loading" class="ui-btn__spinner" aria-hidden="true"></span>
    <slot />
  </button>
</template>

<script>
export default {
  name: 'UiButton',
  props: {
    variant: { type: String, default: 'primary' },
    size: { type: String, default: 'md' },
    loading: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    block: { type: Boolean, default: false },
    to: { type: [String, Object], default: null },
    type: { type: String, default: 'button' }
  },
  computed: {
    classes() {
      return [
        'ui-btn',
        `ui-btn--${this.variant}`,
        `ui-btn--${this.size}`,
        { 'ui-btn--block': this.block, 'ui-btn--loading': this.loading }
      ]
    }
  }
}
</script>

<style scoped>
.ui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid transparent;
  border-radius: var(--cf-radius-sm);
  font-family: var(--cf-font);
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  text-decoration: none;
  transition: background-color 0.15s var(--cf-ease), border-color 0.15s var(--cf-ease), color 0.15s var(--cf-ease), box-shadow 0.15s var(--cf-ease);
}

.ui-btn:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.ui-btn--sm { padding: 8px 12px; font-size: var(--cf-text-sm); min-height: 36px; }
.ui-btn--md { padding: 10px 18px; font-size: var(--cf-text-sm); min-height: 44px; }
.ui-btn--lg { padding: 14px 24px; font-size: var(--cf-text-md); min-height: 52px; }
.ui-btn--block { display: flex; width: 100%; }

.ui-btn--primary { background: var(--cf-green-600); color: var(--cf-white); }
.ui-btn--primary:hover { background: var(--cf-green-700); }

.ui-btn--secondary { background: var(--cf-white); color: var(--cf-ink); border-color: var(--cf-border); }
.ui-btn--secondary:hover { border-color: var(--cf-green-600); color: var(--cf-green-700); }

.ui-btn--ghost { background: transparent; color: var(--cf-green-700); }
.ui-btn--ghost:hover { background: var(--cf-green-50); }

.ui-btn--danger { background: var(--cf-white); color: var(--cf-danger); border-color: #fecaca; }
.ui-btn--danger:hover { background: #fef2f2; }

.ui-btn:disabled,
.ui-btn[aria-disabled='true'] {
  opacity: 0.6;
  cursor: not-allowed;
  pointer-events: none;
}

.ui-btn__spinner {
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: ui-btn-spin 0.7s linear infinite;
}

@keyframes ui-btn-spin {
  to { transform: rotate(360deg); }
}
</style>
