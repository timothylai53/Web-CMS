<template>
  <div class="notes">
    <p v-if="!store.loaded" class="notes__empty">Loading…</p>
    <p v-else-if="!store.items.length" class="notes__empty">
      Nothing yet. Updates on your quotes, orders and reviews will show up here.
    </p>
    <ul v-else class="notes__list">
      <li v-for="note in store.items" :key="note._id">
        <button type="button" :class="['notes__item', { 'notes__item--unread': !note.read }]" @click="open(note)">
          <span class="notes__icon" aria-hidden="true"><UiIcon :name="iconFor(note.type)" :size="16" /></span>
          <span class="notes__text">
            <span class="notes__title">{{ note.title }}</span>
            <span v-if="note.body" class="notes__body">{{ note.body }}</span>
            <span class="notes__time">
              {{ timeAgo(note.createdAt) }}<span v-if="!note.read" class="cf-sr-only">, unread</span>
            </span>
          </span>
          <span v-if="!note.read" class="notes__dot" aria-hidden="true"></span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script>
import { useNotificationsStore } from '@/stores/notifications'
import { timeAgo } from '@/utils/format.js'
import UiIcon from '@/components/ui/UiIcon.vue'

const ICONS = {
  'quote-requested': 'file-text',
  'quote-ready': 'file-text',
  'quote-accepted': 'check',
  'quote-declined': 'x',
  'order-placed': 'bag',
  'order-cancelled': 'x',
  'payment-received': 'money',
  'order-status': 'truck',
  review: 'star'
}

// The notification list shared by the customer's bell and the caterer's Notifications page
export default {
  name: 'NotificationList',
  components: { UiIcon },
  emits: ['opened'],
  setup() {
    return { store: useNotificationsStore() }
  },
  methods: {
    timeAgo,
    iconFor(type) {
      return ICONS[type] || 'bell'
    },
    open(note) {
      this.store.markRead(note)
      this.$emit('opened', note)
      if (note.link && note.link !== this.$route.path) this.$router.push(note.link)
    }
  }
}
</script>

<style scoped>
.notes__empty {
  padding: 24px 16px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
  text-align: center;
}

.notes__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.notes__item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 12px 16px;
  border: 0;
  border-bottom: 1px solid var(--cf-border-soft);
  background: transparent;
  color: var(--cf-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.notes__item:hover {
  background: var(--cf-surface);
}

.notes__item:focus-visible {
  outline: none;
  box-shadow: inset var(--cf-focus);
}

.notes__item--unread {
  background: var(--cf-green-50);
}

.notes__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--cf-white);
  border: 1px solid var(--cf-border);
  color: var(--cf-green-700);
}

.notes__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.notes__title {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.notes__body {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.notes__time {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.notes__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--cf-green-600);
}
</style>
