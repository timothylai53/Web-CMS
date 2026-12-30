<template>
  <div :class="['portal', { 'portal--collapsed': navCollapsed }]">
    <a href="#pp-main" class="portal__skip">Skip to content</a>

    <header class="portal__bar">
      <button
        type="button"
        class="portal__menu"
        aria-label="Open menu"
        :aria-expanded="navOpen ? 'true' : 'false'"
        @click="navOpen = true"
      >
        <UiIcon name="menu" />
        <span v-if="totalBadges" class="portal__menu-dot" aria-hidden="true"></span>
      </button>
      <router-link to="/provider/dashboard" class="portal__bar-brand" aria-label="CaterFlow seller dashboard">
        <BrandLogo />
      </router-link>
      <span class="portal__bar-spacer"></span>
    </header>

    <PortalSidebar
      :open="navOpen"
      :collapsed="navCollapsed"
      :groups="navGroups"
      :shop="shopCard"
      tag="Seller"
      home-to="/provider/dashboard"
      home-label="CaterFlow seller dashboard"
      menu-label="Caterer menu"
      @close="navOpen = false"
      @sign-out="signOut"
      @toggle-collapse="toggleCollapsed"
    />
    <div v-if="navOpen" class="portal__overlay" aria-hidden="true" @click="navOpen = false"></div>

    <main id="pp-main" :class="['pp-main', { 'pp-main--bleed': $route.meta.fullBleed }]" tabindex="-1">
      <router-view />
    </main>

    <UiToast />
    <UiConfirmHost />
  </div>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useProviderWorkStore } from '@/stores/providerWork'
import { useNotificationsStore } from '@/stores/notifications'
import { assetUrl } from '@/services/api'
import PortalSidebar from '@/components/portal/PortalSidebar.vue'
import BrandLogo from '@/components/storefront/BrandLogo.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiToast from '@/components/ui/UiToast.vue'
import UiConfirmHost from '@/components/ui/UiConfirmHost.vue'
import { lockScroll, unlockScroll } from '@/utils/scrollLock.js'
import { browserStorage, readNavCollapsed, saveNavCollapsed } from '@/utils/navPreference.js'

export default {
  name: 'ProviderLayout',
  components: { PortalSidebar, BrandLogo, UiIcon, UiToast, UiConfirmHost },
  setup() {
    return { authStore: useAuthStore(), chatStore: useChatStore(), work: useProviderWorkStore(), notifications: useNotificationsStore() }
  },
  data() {
    return { navOpen: false, navCollapsed: readNavCollapsed(browserStorage()) }
  },
  computed: {
    shopCard() {
      const user = this.authStore.user
      return {
        name: user?.businessName || user?.fullName || user?.username || 'My shop',
        logo: this.work.shop?.logo ? assetUrl(this.work.shop.logo) : '',
        link: user?.id ? `/caterers/${user.id}` : ''
      }
    },
    navGroups() {
      const badges = this.work.badges
      return [
        { title: '', links: [{ to: '/provider/dashboard', label: 'Dashboard', icon: 'grid' }] },
        {
          title: 'Sales',
          links: [
            { to: '/provider/orders', label: 'Orders', icon: 'bag', badge: badges.orders },
            { to: '/provider/quotations', label: 'Quotations', icon: 'file-text', badge: badges.quotations },
            { to: '/provider/reviews', label: 'Reviews', icon: 'star' }
          ]
        },
        { title: 'Menu', links: [{ to: '/provider/menu', label: 'Packages & dishes', icon: 'book' }] },
        {
          title: 'Operations',
          links: [
            { to: '/provider/events', label: 'Events', icon: 'calendar' },
            { to: '/provider/inventory', label: 'Inventory', icon: 'box' },
            { to: '/provider/logistics', label: 'Logistics', icon: 'truck' },
            { to: '/provider/reports', label: 'Reports', icon: 'chart' }
          ]
        },
        {
          title: 'Account',
          links: [
            { to: '/provider/notifications', label: 'Notifications', icon: 'bell', badge: this.notifications.unreadCount },
            { to: '/provider/chat', label: 'Messages', icon: 'chat', badge: this.chatStore.unreadCount },
            { to: '/provider/profile', label: 'Shop profile', icon: 'store' }
          ]
        }
      ]
    },
    totalBadges() {
      return this.work.badges.orders + this.work.badges.quotations + (this.chatStore.unreadCount || 0) + this.notifications.unreadCount
    }
  },
  watch: {
    // The drawer closes whenever the caterer moves to another page.
    '$route.fullPath'() {
      this.navOpen = false
    },
    navOpen(isOpen) {
      if (isOpen) lockScroll()
      else unlockScroll()
    }
  },
  mounted() {
    window.addEventListener('keydown', this.onKeydown)
    this.chatStore.startPolling()
    this.work.startFor(this.authStore.user?.id)
    this.work.startPolling()
    this.notifications.start()
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeydown)
    if (this.navOpen) unlockScroll()
    this.chatStore.stopPolling()
    this.work.stopPolling()
    this.notifications.stop()
  },
  methods: {
    toggleCollapsed() {
      this.navCollapsed = !this.navCollapsed
      saveNavCollapsed(browserStorage(), this.navCollapsed)
    },
    onKeydown(event) {
      if (event.key === 'Escape' && this.navOpen) this.navOpen = false
    },
    signOut() {
      this.chatStore.stopPolling()
      this.work.reset()
      this.notifications.stop()
      this.authStore.logout()
      this.$router.push('/')
    }
  }
}
</script>

<style scoped>
.portal {
  /* Sidebar width, shared with PortalSidebar; the icon strip narrows it on desktop */
  --pp-nav-width: 256px;
  min-height: 100vh;
  background: var(--cf-surface);
  font-family: var(--cf-font);
}

.portal__skip {
  position: absolute;
  top: -100px;
  left: 12px;
  z-index: 100;
  padding: 8px 14px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-ink);
  color: var(--cf-white);
  font-weight: 600;
}

.portal__skip:focus {
  top: 12px;
}

.portal__bar {
  display: none;
}

.pp-main {
  min-height: 100vh;
  margin-left: var(--pp-nav-width);
  padding: 28px 32px 48px;
  outline: none;
  transition: margin-left 0.2s var(--cf-ease);
}

@media (min-width: 1024px) {
  .portal--collapsed {
    --pp-nav-width: 72px;
  }
}

.pp-main--bleed {
  padding: 0;
}

.portal__overlay {
  position: fixed;
  inset: 0;
  z-index: 55;
  background: rgba(15, 23, 42, 0.45);
}

@media (max-width: 1023px) {
  .portal__bar {
    position: sticky;
    top: 0;
    z-index: 40;
    display: flex;
    height: 60px;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    border-bottom: 1px solid var(--cf-border);
    background: var(--cf-white);
  }

  .portal__menu {
    position: relative;
    display: inline-flex;
    padding: 8px;
    border: 0;
    border-radius: var(--cf-radius-sm);
    background: none;
    color: var(--cf-ink);
    cursor: pointer;
  }

  .portal__menu:focus-visible,
  .portal__bar-brand:focus-visible {
    outline: none;
    box-shadow: var(--cf-focus);
  }

  .portal__menu-dot {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 9px;
    height: 9px;
    border: 2px solid var(--cf-white);
    border-radius: 50%;
    background: var(--cf-danger);
  }

  .portal__bar-brand {
    text-decoration: none;
  }

  .portal__bar-spacer {
    flex: 1;
  }

  .pp-main {
    min-height: calc(100vh - 60px);
    margin-left: 0;
    padding: 20px 16px 40px;
  }

  .pp-main--bleed {
    padding: 0;
  }
}
</style>
