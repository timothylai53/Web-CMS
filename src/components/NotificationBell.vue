<template>
  <div ref="root" class="bell" @keydown.esc="open = false">
    <button
      type="button"
      class="bell__btn"
      :aria-label="label"
      aria-haspopup="true"
      :aria-expanded="open ? 'true' : 'false'"
      @click="toggle"
    >
      <UiIcon name="bell" :size="20" />
      <span v-if="store.unreadCount" class="bell__count" aria-hidden="true">{{ store.unreadCount > 9 ? '9+' : store.unreadCount }}</span>
    </button>

    <div v-if="open" class="bell__panel" role="dialog" aria-label="Notifications">
      <div class="bell__head">
        <h2 class="bell__heading">Notifications</h2>
        <button v-if="store.unreadCount" type="button" class="bell__all" @click="store.markAllRead()">Mark all as read</button>
      </div>
      <div class="bell__scroll">
        <NotificationList @opened="open = false" />
      </div>
    </div>
  </div>
</template>

<script>
import { useNotificationsStore } from '@/stores/notifications'
import NotificationList from './NotificationList.vue'
import UiIcon from '@/components/ui/UiIcon.vue'

// The customer's notification bell in the top bar. The layout starts and stops the checking.
export default {
  name: 'NotificationBell',
  components: { NotificationList, UiIcon },
  setup() {
    return { store: useNotificationsStore() }
  },
  data() {
    return { open: false }
  },
  computed: {
    label() {
      const unread = this.store.unreadCount
      return unread ? `Notifications, ${unread} unread` : 'Notifications'
    }
  },
  watch: {
    $route() {
      this.open = false
    }
  },
  mounted() {
    document.addEventListener('click', this.onDocumentClick)
  },
  beforeUnmount() {
    document.removeEventListener('click', this.onDocumentClick)
  },
  methods: {
    toggle() {
      this.open = !this.open
      if (this.open) this.store.refresh()
    },
    onDocumentClick(event) {
      if (this.open && this.$refs.root && !this.$refs.root.contains(event.target)) this.open = false
    }
  }
}
</script>

<style scoped>
.bell {
  position: relative;
}

.bell__btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--cf-border);
  border-radius: 50%;
  background: var(--cf-white);
  color: var(--cf-ink);
  cursor: pointer;
}

.bell__btn:hover {
  border-color: #cbd5e1;
}

.bell__btn:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.bell__count {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border: 2px solid var(--cf-white);
  border-radius: var(--cf-radius-pill);
  background: var(--cf-danger);
  color: var(--cf-white);
  font-size: 10px;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
}

.bell__panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 60;
  width: 380px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-lg);
  overflow: hidden;
}

.bell__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--cf-border);
}

.bell__heading {
  margin: 0;
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
  font-weight: 700;
}

.bell__all {
  border: 0;
  background: none;
  color: var(--cf-green-700);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.bell__scroll {
  max-height: min(70vh, 480px);
  overflow-y: auto;
}

@media (max-width: 768px) {
  .bell__panel {
    position: fixed;
    top: 68px;
    right: 16px;
    left: 16px;
    width: auto;
  }
}
</style>
