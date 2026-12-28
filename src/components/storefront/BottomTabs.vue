<template>
  <nav class="tabs" aria-label="Quick navigation">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.to"
      :to="tab.to"
      :class="['tabs__item', { 'is-active': isActive(tab) }]"
      :aria-current="isActive(tab) ? 'page' : undefined"
    >
      <span class="tabs__icon">
        <UiIcon :name="tab.icon" :size="22" />
        <span v-if="tab.count" class="tabs__badge">{{ tab.count > 9 ? '9+' : tab.count }}</span>
      </span>
      <span class="tabs__label">{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<script>
import { useChatStore } from '@/stores/chat'
import { useQuotationsStore } from '@/stores/quotations'
import UiIcon from '@/components/ui/UiIcon.vue'

export default {
  name: 'BottomTabs',
  components: { UiIcon },
  setup() {
    return { chatStore: useChatStore(), quotationsStore: useQuotationsStore() }
  },
  computed: {
    tabs() {
      return [
        { to: '/', label: 'Home', icon: 'home', exact: true },
        { to: '/caterers', label: 'Caterers', icon: 'search' },
        { to: '/quotations', label: 'Quotes', icon: 'file-text', count: this.quotationsStore.quotedQuotations.length },
        { to: '/orders', label: 'Orders', icon: 'receipt' },
        { to: '/chat', label: 'Chat', icon: 'chat', count: this.chatStore.unreadCount || 0 }
      ]
    }
  },
  methods: {
    isActive(tab) {
      const path = this.$route.path
      if (tab.exact) return path === tab.to
      return path === tab.to || path.startsWith(`${tab.to}/`) || (tab.to === '/caterers' && path.startsWith('/packages/'))
    }
  }
}
</script>

<style scoped>
.tabs {
  display: none;
}

@media (max-width: 768px) {
  .tabs {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 60;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    height: 64px;
    padding-bottom: env(safe-area-inset-bottom);
    border-top: 1px solid var(--cf-border);
    background: var(--cf-white);
    box-shadow: 0 -4px 12px rgba(15, 23, 42, 0.05);
  }
}

.tabs__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  color: var(--cf-muted);
  font-size: 11px;
  font-weight: 600;
}

.tabs__item.is-active {
  color: var(--cf-green-700);
}

.tabs__icon {
  position: relative;
  display: inline-flex;
}

.tabs__badge {
  position: absolute;
  top: -4px;
  right: -10px;
  min-width: 18px;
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
</style>
