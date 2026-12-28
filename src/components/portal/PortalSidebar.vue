<template>
  <aside :class="['portal-nav', { 'is-open': open, 'is-collapsed': collapsed }]" aria-label="Caterer menu">
    <div class="portal-nav__top">
      <router-link to="/provider/dashboard" class="portal-nav__brand" aria-label="CaterFlow seller dashboard">
        <BrandLogo />
        <span class="portal-nav__tag">Seller</span>
      </router-link>
      <button type="button" class="portal-nav__close" aria-label="Close menu" @click="$emit('close')">
        <UiIcon name="x" />
      </button>
    </div>

    <div class="portal-nav__shop" @mouseenter="showTip($event, businessName)" @mouseleave="hideTip">
      <UiAvatar :src="logoSrc" :name="businessName" :size="40" shape="rounded" />
      <div class="portal-nav__shop-text">
        <p class="portal-nav__shop-name">{{ businessName }}</p>
        <router-link v-if="shopLink" :to="shopLink" class="portal-nav__shop-link">
          View my shop <UiIcon name="external" :size="13" />
        </router-link>
      </div>
    </div>

    <nav class="portal-nav__links">
      <div v-for="group in groups" :key="group.title || group.links[0].to" class="portal-nav__group">
        <p v-if="group.title" class="portal-nav__group-title">{{ group.title }}</p>
        <router-link
          v-for="link in group.links"
          :key="link.to"
          :to="link.to"
          class="portal-nav__link"
          active-class="is-active"
          @mouseenter="showTip($event, tipFor(link))"
          @mouseleave="hideTip"
          @focus="showTip($event, tipFor(link))"
          @blur="hideTip"
        >
          <UiIcon :name="link.icon" :size="18" />
          <span class="portal-nav__label">{{ link.label }}</span>
          <span v-if="link.badge" class="portal-nav__badge" :aria-label="`${link.badge} waiting`">{{ link.badge }}</span>
        </router-link>
      </div>
    </nav>

    <div class="portal-nav__foot">
      <button
        type="button"
        class="portal-nav__action portal-nav__collapse"
        :aria-expanded="collapsed ? 'false' : 'true'"
        @click="toggle"
        @mouseenter="showTip($event, 'Expand menu')"
        @mouseleave="hideTip"
        @focus="showTip($event, 'Expand menu')"
        @blur="hideTip"
      >
        <UiIcon :name="collapsed ? 'chevron-right' : 'chevron-left'" :size="18" />
        <span class="portal-nav__label">{{ collapsed ? 'Expand menu' : 'Collapse menu' }}</span>
      </button>
      <button
        type="button"
        class="portal-nav__action portal-nav__signout"
        @click="$emit('sign-out')"
        @mouseenter="showTip($event, 'Sign out')"
        @mouseleave="hideTip"
        @focus="showTip($event, 'Sign out')"
        @blur="hideTip"
      >
        <UiIcon name="log-out" :size="18" />
        <span class="portal-nav__label">Sign out</span>
      </button>
    </div>

    <!-- Labels for the icon strip. Fixed so the scrolling link list can't clip them; screen readers use the hidden labels instead. -->
    <div v-if="collapsed && tip.text" class="portal-nav__tip" aria-hidden="true" :style="{ top: `${tip.top}px` }">{{ tip.text }}</div>
  </aside>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useProviderWorkStore } from '@/stores/providerWork'
import { assetUrl } from '@/services/api'
import BrandLogo from '@/components/storefront/BrandLogo.vue'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiIcon from '@/components/ui/UiIcon.vue'

export default {
  name: 'PortalSidebar',
  components: { BrandLogo, UiAvatar, UiIcon },
  props: {
    open: { type: Boolean, default: false },
    // Desktop only: icons without labels
    collapsed: { type: Boolean, default: false }
  },
  emits: ['close', 'sign-out', 'toggle-collapse'],
  setup() {
    return { authStore: useAuthStore(), chatStore: useChatStore(), work: useProviderWorkStore() }
  },
  data() {
    return { tip: { text: '', top: 0 } }
  },
  watch: {
    '$route.fullPath'() {
      this.hideTip()
    }
  },
  methods: {
    toggle() {
      this.hideTip()
      this.$emit('toggle-collapse')
    },
    tipFor(link) {
      return link.badge ? `${link.label} · ${link.badge} waiting` : link.label
    },
    showTip(event, text) {
      // The drawer on smaller screens always shows labels, even with the strip saved
      if (!this.collapsed || !window.matchMedia('(min-width: 1024px)').matches) return
      const box = event.currentTarget.getBoundingClientRect()
      this.tip = { text, top: box.top + box.height / 2 }
    },
    hideTip() {
      this.tip = { text: '', top: 0 }
    }
  },
  computed: {
    businessName() {
      const user = this.authStore.user
      return user?.businessName || user?.fullName || user?.username || 'My shop'
    },
    shopLink() {
      return this.authStore.user?.id ? `/caterers/${this.authStore.user.id}` : ''
    },
    logoSrc() {
      return this.work.shop?.logo ? assetUrl(this.work.shop.logo) : ''
    },
    groups() {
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
            { to: '/provider/chat', label: 'Messages', icon: 'chat', badge: this.chatStore.unreadCount },
            { to: '/provider/profile', label: 'Shop profile', icon: 'store' }
          ]
        }
      ]
    }
  }
}
</script>

<style scoped>
.portal-nav {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 60;
  display: flex;
  width: var(--pp-nav-width, 256px);
  flex-direction: column;
  overflow-x: hidden;
  border-right: 1px solid var(--cf-border);
  background: var(--cf-white);
}

.portal-nav__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 18px 14px;
}

.portal-nav__brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  text-decoration: none;
}

.portal-nav__tag {
  padding: 2px 8px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-green-100);
  color: var(--cf-green-700);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.portal-nav__close {
  display: none;
  padding: 6px;
  border: 0;
  border-radius: var(--cf-radius-sm);
  background: none;
  color: var(--cf-text);
  cursor: pointer;
}

.portal-nav__shop {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 4px 14px 8px;
  padding: 10px;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
}

.portal-nav__shop-text {
  min-width: 0;
}

.portal-nav__shop-name {
  overflow: hidden;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.portal-nav__shop-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--cf-green-700);
  font-size: var(--cf-text-xs);
  font-weight: 600;
  text-decoration: none;
}

.portal-nav__shop-link:hover {
  text-decoration: underline;
}

.portal-nav__links {
  flex: 1;
  overflow-y: auto;
  padding: 4px 12px 12px;
}

.portal-nav__group + .portal-nav__group {
  margin-top: 14px;
}

.portal-nav__group-title {
  margin: 0 10px 4px;
  color: var(--cf-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.portal-nav__link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 10px;
  border-radius: var(--cf-radius-sm);
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
  transition: background 0.15s var(--cf-ease), color 0.15s var(--cf-ease);
}

.portal-nav__link:hover {
  background: var(--cf-surface);
  color: var(--cf-ink);
}

.portal-nav__link.is-active {
  background: var(--cf-green-50);
  color: var(--cf-green-700);
}

.portal-nav__link:focus-visible,
.portal-nav__action:focus-visible,
.portal-nav__close:focus-visible,
.portal-nav__brand:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.portal-nav__label {
  flex: 1;
  white-space: nowrap;
}

.portal-nav__badge {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-danger);
  color: var(--cf-white);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}

.portal-nav__foot {
  display: grid;
  gap: 2px;
  margin: 0 12px 14px;
  padding-top: 8px;
  border-top: 1px solid var(--cf-border-soft);
}

.portal-nav__action {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 10px;
  border: 0;
  border-radius: var(--cf-radius-sm);
  background: none;
  color: var(--cf-text);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.portal-nav__action:hover {
  background: var(--cf-surface);
  color: var(--cf-ink);
}

.portal-nav__signout:hover {
  color: var(--cf-danger);
}

.portal-nav__tip {
  position: fixed;
  left: calc(var(--pp-nav-width, 72px) + 8px);
  z-index: 70;
  padding: 6px 10px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-ink);
  box-shadow: var(--cf-shadow-md);
  color: var(--cf-white);
  font-size: var(--cf-text-xs);
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
  transform: translateY(-50%);
}

/* Desktop icon strip */
@media (min-width: 1024px) {
  .portal-nav {
    transition: width 0.2s var(--cf-ease);
  }

  .portal-nav.is-collapsed .portal-nav__top {
    justify-content: center;
    padding: 18px 0 14px;
  }

  .portal-nav.is-collapsed :deep(.brand__name),
  .portal-nav.is-collapsed .portal-nav__tag,
  .portal-nav.is-collapsed .portal-nav__shop-text {
    display: none;
  }

  .portal-nav.is-collapsed .portal-nav__shop {
    justify-content: center;
    margin: 4px 12px 8px;
    padding: 6px 0;
    background: none;
  }

  .portal-nav.is-collapsed .portal-nav__group-title {
    height: 1px;
    margin: 0 8px 8px;
    overflow: hidden;
    background: var(--cf-border-soft);
    font-size: 0;
  }

  .portal-nav.is-collapsed .portal-nav__group + .portal-nav__group {
    margin-top: 10px;
  }

  .portal-nav.is-collapsed .portal-nav__link,
  .portal-nav.is-collapsed .portal-nav__action {
    position: relative;
    justify-content: center;
    padding: 10px 0;
  }

  /* Still read by screen readers; the tooltip shows it on hover and focus */
  .portal-nav.is-collapsed .portal-nav__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  .portal-nav.is-collapsed .portal-nav__badge {
    position: absolute;
    top: 2px;
    right: 6px;
    min-width: 18px;
    padding: 0 4px;
    border: 2px solid var(--cf-white);
    font-size: 10px;
    line-height: 14px;
  }
}

@media (max-width: 1023px) {
  .portal-nav {
    width: min(300px, 86vw);
    box-shadow: var(--cf-shadow-lg);
    transform: translateX(-100%);
    transition: transform 0.25s var(--cf-ease);
    visibility: hidden;
  }

  .portal-nav.is-open {
    transform: translateX(0);
    visibility: visible;
  }

  .portal-nav__close {
    display: inline-flex;
  }

  /* Phones and tablets use the slide-out drawer, which never collapses */
  .portal-nav__collapse {
    display: none;
  }
}
</style>
