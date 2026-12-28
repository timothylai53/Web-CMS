<template>
  <div class="ui-toasts" aria-live="polite" aria-atomic="false">
    <TransitionGroup name="ui-toast">
      <div
        v-for="toast in toastStore.toasts"
        :key="toast.id"
        :class="['ui-toast', `ui-toast--${toast.tone}`]"
        :role="toast.tone === 'error' ? 'alert' : 'status'"
      >
        <span class="ui-toast__icon">
          <UiIcon :name="toast.tone === 'error' ? 'x' : 'check'" :size="16" />
        </span>
        <span class="ui-toast__message">{{ toast.message }}</span>
        <button type="button" class="ui-toast__close" aria-label="Dismiss" @click="toastStore.dismiss(toast.id)">
          <UiIcon name="x" :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<script>
import { useToastStore } from '@/stores/toast.js'
import UiIcon from './UiIcon.vue'

export default {
  name: 'UiToast',
  components: { UiIcon },
  setup() {
    return { toastStore: useToastStore() }
  }
}
</script>

<style scoped>
.ui-toasts {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(380px, calc(100vw - 32px));
  pointer-events: none;
  font-family: var(--cf-font);
}

@media (max-width: 768px) {
  .ui-toasts {
    right: 16px;
    bottom: 80px;
  }
}

.ui-toast {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--cf-radius);
  background: var(--cf-ink);
  color: var(--cf-white);
  box-shadow: var(--cf-shadow-lg);
  font-size: var(--cf-text-sm);
  pointer-events: auto;
}

.ui-toast__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 50%;
}

.ui-toast--success .ui-toast__icon { background: var(--cf-green-600); }
.ui-toast--error .ui-toast__icon { background: var(--cf-danger); }
.ui-toast--info .ui-toast__icon { background: var(--cf-info); }

.ui-toast__message {
  flex: 1;
  line-height: 1.45;
  padding-top: 1px;
}

.ui-toast__close {
  display: inline-flex;
  padding: 2px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #cbd5e1;
  cursor: pointer;
}

.ui-toast__close:hover { color: var(--cf-white); }
.ui-toast__close:focus-visible { outline: none; box-shadow: var(--cf-focus); }

.ui-toast-enter-active,
.ui-toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.ui-toast-enter-from,
.ui-toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
