<template>
  <header class="topbar">
    <div class="cf-container topbar__inner">
      <RouterLink to="/" class="topbar__logo" aria-label="CaterFlow home">
        <BrandLogo />
      </RouterLink>

      <nav class="topbar__nav" aria-label="Main">
        <RouterLink to="/caterers" class="topbar__link">Caterers</RouterLink>
        <RouterLink :to="{ path: '/', hash: '#how-it-works' }" class="topbar__link">How it works</RouterLink>
        <RouterLink to="/register?role=cateringProvider" class="topbar__link">Become a caterer</RouterLink>
      </nav>

      <NotificationBell v-if="isCustomer" class="topbar__bell" />

      <div class="topbar__actions">
        <template v-if="!isSignedIn">
          <UiButton variant="ghost" to="/login">Sign in</UiButton>
          <UiButton to="/register">Join free</UiButton>
        </template>

        <UiButton v-else-if="dashboardPath" :to="dashboardPath">Dashboard</UiButton>

        <div v-else ref="account" class="account">
          <button
            type="button"
            class="account__trigger"
            :aria-expanded="accountOpen ? 'true' : 'false'"
            aria-haspopup="menu"
            @click="accountOpen = !accountOpen"
          >
            <UiAvatar :name="userName" :size="32" />
            <span class="account__name">{{ firstName }}</span>
            <span v-if="attentionCount" class="account__dot" aria-hidden="true"></span>
            <UiIcon name="chevron-down" :size="16" />
          </button>
          <div v-if="accountOpen" class="account__menu" role="menu" @keydown.esc="accountOpen = false">
            <p class="account__hello">Signed in as <strong>{{ userName }}</strong></p>
            <RouterLink v-for="item in accountLinks" :key="item.to" :to="item.to" class="account__item" role="menuitem">
              <UiIcon :name="item.icon" :size="18" />
              <span>{{ item.label }}</span>
              <span v-if="item.count" class="account__count">{{ item.count }}</span>
            </RouterLink>
            <button type="button" class="account__item account__item--danger" role="menuitem" @click="signOut">
              <UiIcon name="log-out" :size="18" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        class="topbar__menu-btn"
        :aria-expanded="drawerOpen ? 'true' : 'false'"
        aria-controls="cf-mobile-menu"
        :aria-label="drawerOpen ? 'Close menu' : 'Open menu'"
        @click="drawerOpen = !drawerOpen"
      >
        <UiIcon :name="drawerOpen ? 'x' : 'menu'" :size="24" />
        <span v-if="attentionCount && !drawerOpen" class="topbar__menu-dot" aria-hidden="true"></span>
      </button>
    </div>

    <div v-if="drawerOpen" id="cf-mobile-menu" class="drawer">
      <div class="cf-container drawer__inner">
        <p v-if="isSignedIn" class="drawer__hello">Hi, {{ firstName }}</p>
        <RouterLink to="/caterers" class="drawer__link">Browse caterers</RouterLink>
        <RouterLink :to="{ path: '/', hash: '#how-it-works' }" class="drawer__link">How it works</RouterLink>
        <template v-if="isCustomer">
          <RouterLink v-for="item in accountLinks" :key="item.to" :to="item.to" class="drawer__link">
            {{ item.label }}
            <span v-if="item.count" class="account__count">{{ item.count }}</span>
          </RouterLink>
        </template>
        <RouterLink v-if="dashboardPath" :to="dashboardPath" class="drawer__link">Dashboard</RouterLink>
        <RouterLink to="/register?role=cateringProvider" class="drawer__link">Become a caterer</RouterLink>
        <div class="drawer__actions">
          <template v-if="!isSignedIn">
            <UiButton variant="secondary" block to="/login">Sign in</UiButton>
            <UiButton block to="/register">Join free</UiButton>
          </template>
          <UiButton v-else variant="secondary" block @click="signOut">Sign out</UiButton>
        </div>
      </div>
    </div>
  </header>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useQuotationsStore } from '@/stores/quotations'
import BrandLogo from './BrandLogo.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import NotificationBell from '@/components/NotificationBell.vue'

export default {
  name: 'TopBar',
  components: { BrandLogo, UiButton, UiAvatar, UiIcon, NotificationBell },
  setup() {
    return { authStore: useAuthStore(), chatStore: useChatStore(), quotationsStore: useQuotationsStore() }
  },
  data() {
    return { accountOpen: false, drawerOpen: false }
  },
  computed: {
    isSignedIn() {
      return this.authStore.isAuthenticated
    },
    isCustomer() {
      return this.authStore.isCustomer
    },
    dashboardPath() {
      if (this.authStore.isSuperAdmin) return '/superadmin/dashboard'
      if (this.authStore.isCateringProvider) return '/provider/dashboard'
      return ''
    },
    userName() {
      return this.authStore.user?.fullName || this.authStore.user?.username || 'Customer'
    },
    firstName() {
      return this.userName.split(' ')[0]
    },
    // Quotes the caterer has priced and that now wait for the customer.
    quotesToReview() {
      return this.quotationsStore.quotedQuotations.length
    },
    unreadMessages() {
      return this.chatStore.unreadCount || 0
    },
    attentionCount() {
      return this.isCustomer ? this.quotesToReview + this.unreadMessages : 0
    },
    accountLinks() {
      return [
        { to: '/quotations', label: 'My quotations', icon: 'file-text', count: this.quotesToReview },
        { to: '/orders', label: 'My orders', icon: 'receipt', count: 0 },
        { to: '/chat', label: 'Messages', icon: 'chat', count: this.unreadMessages },
        { to: '/account', label: 'My account', icon: 'user', count: 0 }
      ]
    }
  },
  watch: {
    $route() {
      this.accountOpen = false
      this.drawerOpen = false
    }
  },
  mounted() {
    document.addEventListener('click', this.onDocumentClick)
  },
  beforeUnmount() {
    document.removeEventListener('click', this.onDocumentClick)
  },
  methods: {
    onDocumentClick(event) {
      if (this.accountOpen && this.$refs.account && !this.$refs.account.contains(event.target)) {
        this.accountOpen = false
      }
    },
    signOut() {
      this.chatStore.stopPolling()
      this.authStore.logout()
      this.accountOpen = false
      this.drawerOpen = false
      this.$router.push('/')
    }
  }
}
</script>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: saturate(180%) blur(8px);
  border-bottom: 1px solid var(--cf-border);
}

.topbar__inner {
  display: flex;
  align-items: center;
  gap: 32px;
  height: 68px;
}

.topbar__logo {
  display: inline-flex;
  border-radius: var(--cf-radius-sm);
}

.topbar__nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.topbar__link {
  padding: 8px 12px;
  border-radius: var(--cf-radius-sm);
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.topbar__link:hover {
  color: var(--cf-ink);
  background: var(--cf-surface);
}

.topbar__link.router-link-exact-active:not([href*='#']) {
  color: var(--cf-green-700);
}

.topbar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.account {
  position: relative;
}

/* The bell sits just left of the account menu, and stays visible on phones */
.topbar__bell {
  margin-left: auto;
}

.topbar__bell + .topbar__actions {
  margin-left: -24px;
}

.account__trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px 4px 4px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-pill);
  background: var(--cf-white);
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.account__trigger:hover {
  border-color: #cbd5e1;
}

.account__dot,
.topbar__menu-dot {
  position: absolute;
  top: 2px;
  left: 28px;
  width: 10px;
  height: 10px;
  border: 2px solid var(--cf-white);
  border-radius: 50%;
  background: var(--cf-danger);
}

.account__menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 260px;
  padding: 8px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-lg);
}

.account__hello {
  padding: 8px 10px 10px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--cf-border-soft);
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.account__hello strong {
  color: var(--cf-ink);
}

.account__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px;
  border: none;
  border-radius: var(--cf-radius-sm);
  background: none;
  color: var(--cf-ink);
  font-family: var(--cf-font);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.account__item:hover {
  background: var(--cf-surface);
}

.account__item--danger {
  color: var(--cf-danger);
}

.account__count {
  margin-left: auto;
  min-width: 22px;
  padding: 1px 7px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-danger);
  color: var(--cf-white);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  text-align: center;
}

.topbar__menu-btn {
  position: relative;
  display: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-left: auto;
  border: none;
  border-radius: var(--cf-radius-sm);
  background: transparent;
  color: var(--cf-ink);
  cursor: pointer;
}

.topbar__menu-dot {
  top: 8px;
  left: auto;
  right: 8px;
}

.drawer {
  border-top: 1px solid var(--cf-border-soft);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-md);
}

.drawer__inner {
  display: flex;
  flex-direction: column;
  padding-top: 8px;
  padding-bottom: 16px;
}

.drawer__hello {
  padding: 8px 0;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.drawer__link {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 0;
  border-bottom: 1px solid var(--cf-border-soft);
  color: var(--cf-ink);
  font-weight: 600;
}

.drawer__actions {
  display: grid;
  gap: 10px;
  margin-top: 16px;
}

@media (max-width: 1024px) {
  .topbar__nav .topbar__link:last-child {
    display: none;
  }
}

@media (max-width: 768px) {
  .topbar__inner {
    height: 60px;
  }

  .topbar__nav,
  .topbar__actions {
    display: none;
  }

  .topbar__menu-btn {
    display: inline-flex;
  }

  .topbar__bell {
    margin-right: -24px;
  }

  .topbar__bell ~ .topbar__menu-btn {
    margin-left: 0;
  }
}
</style>
