<template>
  <div class="cf-app">
    <a href="#cf-main" class="cf-skip">Skip to content</a>
    <TopBar />
    <main id="cf-main" class="cf-main" tabindex="-1">
      <RouterView />
    </main>
    <SiteFooter v-if="!$route.meta.hideFooter" />
    <BottomTabs v-if="!isStaff" />
    <AIChatWidget v-if="isCustomer" />
    <UiToast />
    <UiConfirmHost />
  </div>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useQuotationsStore } from '@/stores/quotations'
import { useNotificationsStore } from '@/stores/notifications'
import TopBar from '@/components/storefront/TopBar.vue'
import SiteFooter from '@/components/storefront/SiteFooter.vue'
import BottomTabs from '@/components/storefront/BottomTabs.vue'
import AIChatWidget from '@/components/AIChatWidget.vue'
import UiToast from '@/components/ui/UiToast.vue'
import UiConfirmHost from '@/components/ui/UiConfirmHost.vue'

export default {
  name: 'CustomerLayout',
  components: { TopBar, SiteFooter, BottomTabs, AIChatWidget, UiToast, UiConfirmHost },
  setup() {
    return { authStore: useAuthStore(), chatStore: useChatStore(), quotationsStore: useQuotationsStore(), notifications: useNotificationsStore() }
  },
  computed: {
    isCustomer() {
      return this.authStore.isAuthenticated && this.authStore.isCustomer
    },
    isStaff() {
      return this.authStore.isCateringProvider || this.authStore.isSuperAdmin
    }
  },
  watch: {
    // Start or stop customer background work when someone signs in or out.
    isCustomer: {
      immediate: true,
      handler(signedIn) {
        if (signedIn) {
          this.chatStore.startPolling()
          this.quotationsStore.fetchMyQuotations()
          this.notifications.start()
        } else {
          this.chatStore.stopPolling()
          this.notifications.stop()
        }
      }
    }
  },
  beforeUnmount() {
    this.chatStore.stopPolling()
    this.notifications.stop()
  }
}
</script>

<style scoped>
.cf-skip {
  position: absolute;
  top: -60px;
  left: 16px;
  z-index: 100;
  padding: 10px 16px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-ink);
  color: var(--cf-white);
  font-weight: 700;
}

.cf-skip:focus {
  top: 12px;
}

.cf-main {
  flex: 1;
  outline: none;
}

@media (max-width: 768px) {
  .cf-main {
    padding-bottom: 64px;
  }
}
</style>
