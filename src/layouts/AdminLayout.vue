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
      <router-link to="/superadmin/dashboard" class="portal__bar-brand" aria-label="CaterFlow admin dashboard">
        <BrandLogo />
      </router-link>
      <span class="portal__bar-spacer"></span>
    </header>

    <PortalSidebar
      :open="navOpen"
      :collapsed="navCollapsed"
      :groups="navGroups"
      :shop="shopCard"
      tag="Admin"
      home-to="/superadmin/dashboard"
      home-label="CaterFlow admin dashboard"
      menu-label="Admin menu"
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
import { useAdminWorkStore } from '@/stores/adminWork'
import PortalSidebar from '@/components/portal/PortalSidebar.vue'
import BrandLogo from '@/components/storefront/BrandLogo.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiToast from '@/components/ui/UiToast.vue'
import UiConfirmHost from '@/components/ui/UiConfirmHost.vue'
import { lockScroll, unlockScroll } from '@/utils/scrollLock.js'
import { browserStorage, readNavCollapsed, saveNavCollapsed } from '@/utils/navPreference.js'

// Super-admin back office: same shell as the caterer portal (sidebar, icon strip, phone drawer)
export default {
  name: 'AdminLayout',
  components: { PortalSidebar, BrandLogo, UiIcon, UiToast, UiConfirmHost },
  setup() {
    return { authStore: useAuthStore(), work: useAdminWorkStore() }
  },
  data() {
    return { navOpen: false, navCollapsed: readNavCollapsed(browserStorage()) }
  },
  computed: {
    shopCard() {
      return { name: 'CaterFlow platform', subtitle: this.authStore.user?.email || 'Super admin' }
    },
    navGroups() {
      const badges = this.work.badges
      return [
        {
          title: '',
          links: [
            { to: '/superadmin/dashboard', label: 'Dashboard', icon: 'grid' },
            { to: '/superadmin/activity', label: 'Activity', icon: 'chart' }
          ]
        },
        {
          title: 'Caterers',
          links: [
            { to: '/superadmin/applications', label: 'Applications', icon: 'file-text', badge: badges.applications },
            { to: '/superadmin/change-requests', label: 'Change requests', icon: 'upload', badge: badges.changeRequests },
            { to: '/superadmin/caterers', label: 'Caterers', icon: 'store' }
          ]
        },
        { title: 'People', links: [{ to: '/superadmin/users', label: 'Users', icon: 'users' }] },
        {
          title: 'System',
          links: [
            { to: '/superadmin/settings', label: 'Settings', icon: 'settings' },
            { to: '/superadmin/sign-ins', label: 'Sign-in activity', icon: 'shield' }
          ]
        }
      ]
    },
    totalBadges() {
      return this.work.badges.applications + this.work.badges.changeRequests
    }
  },
  watch: {
    // The drawer closes whenever the admin moves to another page.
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
    this.work.refresh()
    this.work.startPolling()
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeydown)
    if (this.navOpen) unlockScroll()
    this.work.stopPolling()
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
      this.work.reset()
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
