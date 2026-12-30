<template>
  <Teleport to="body">
    <Transition name="ui-modal">
      <div v-if="open" class="ui-modal" @mousedown.self="$emit('close')" @keydown="onKeydown">
        <div
          ref="dialog"
          class="ui-modal__dialog"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          :style="{ maxWidth: width }"
          tabindex="-1"
        >
          <header class="ui-modal__header">
            <h2 :id="titleId" class="ui-modal__title">{{ title }}</h2>
            <button type="button" class="ui-modal__close" aria-label="Close" @click="$emit('close')">
              <UiIcon name="x" />
            </button>
          </header>
          <div class="ui-modal__body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="ui-modal__footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script>
import UiIcon from './UiIcon.vue'
import { lockScroll, unlockScroll } from '@/utils/scrollLock.js'

let modalCount = 0
// The last thing focused outside a dialog. A button that opens a dialog is often disabled while it
// works (Send, Save), which drops its focus; closing the dialog should still return there.
let lastFocused = null
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (event) => {
    if (!event.target.closest?.('.ui-modal')) lastFocused = event.target
  }, true)
}
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default {
  name: 'UiModal',
  components: { UiIcon },
  props: {
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    width: { type: String, default: '520px' }
  },
  emits: ['close'],
  data() {
    modalCount += 1
    return { titleId: `cf-modal-title-${modalCount}`, returnFocusTo: null, locked: false }
  },
  watch: {
    open: {
      immediate: true,
      handler(isOpen) {
        if (isOpen) this.onOpen()
        else this.onClose()
      }
    }
  },
  beforeUnmount() {
    if (this.open) this.onClose()
  },
  methods: {
    onOpen() {
      if (typeof document === 'undefined') return
      const active = document.activeElement
      this.returnFocusTo = active && active !== document.body ? active : lastFocused
      this.locked = true
      lockScroll()
      this.$nextTick(() => {
        const dialog = this.$refs.dialog
        if (!dialog) return
        const body = dialog.querySelector('.ui-modal__body')
        const first = body?.querySelector(FOCUSABLE) || dialog.querySelector(FOCUSABLE) || dialog
        first.focus()
      })
    },
    onClose() {
      if (typeof document === 'undefined') return
      if (this.locked) unlockScroll()
      this.locked = false
      const target = this.returnFocusTo
      this.returnFocusTo = null
      // After the dialog's own leave, once the opener has re-rendered (and is enabled again)
      if (target && typeof target.focus === 'function') {
        this.$nextTick(() => {
          if (target.isConnected && !target.disabled) target.focus()
        })
      }
    },
    onKeydown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        this.$emit('close')
        return
      }
      if (event.key !== 'Tab') return
      const items = [...this.$refs.dialog.querySelectorAll(FOCUSABLE)]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }
}
</script>

<style scoped>
.ui-modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.5);
  font-family: var(--cf-font);
}

.ui-modal__dialog {
  width: 100%;
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  background: var(--cf-white);
  border-radius: var(--cf-radius-lg);
  box-shadow: var(--cf-shadow-lg);
  outline: none;
}

.ui-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 24px 12px;
}

.ui-modal__title {
  margin: 0;
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
  font-weight: 700;
}

.ui-modal__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: var(--cf-radius-sm);
  background: transparent;
  color: var(--cf-muted);
  cursor: pointer;
}

.ui-modal__close:hover {
  background: var(--cf-surface);
  color: var(--cf-ink);
}

.ui-modal__close:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.ui-modal__body {
  padding: 8px 24px 24px;
  overflow-y: auto;
  color: var(--cf-text);
}

.ui-modal__footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid var(--cf-border-soft);
}

.ui-modal-enter-active,
.ui-modal-leave-active {
  transition: opacity 0.18s ease;
}

.ui-modal-enter-from,
.ui-modal-leave-to {
  opacity: 0;
}
</style>
