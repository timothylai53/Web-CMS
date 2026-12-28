<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">{{ greeting }}, {{ businessName }}</h1>
        <p class="pp-sub">{{ today }}</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" to="/provider/menu">
          <UiIcon name="plus" :size="16" /> Add package
        </UiButton>
        <UiButton v-if="shopLink" :to="shopLink">
          <UiIcon name="store" :size="16" /> View my shop
        </UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="work.error && !work.loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your dashboard"
      :message="work.error"
    >
      <UiButton :loading="work.loading" @click="work.refresh()">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <section class="pp-stats" aria-label="Business at a glance">
        <div class="pp-stat">
          <p class="pp-stat__label"><UiIcon name="trending" :size="16" /> This week</p>
          <template v-if="work.loaded">
            <p class="pp-stat__value">{{ formatRM(revenue.week) }}</p>
            <p class="pp-stat__hint">Paid bookings since Monday</p>
          </template>
          <UiSkeleton v-else height="26px" width="70%" style="margin-top:10px" />
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label"><UiIcon name="money" :size="16" /> This month</p>
          <template v-if="work.loaded">
            <p class="pp-stat__value">{{ formatRM(revenue.month) }}</p>
            <p class="pp-stat__hint">{{ formatRM(revenue.allTime) }} all time</p>
          </template>
          <UiSkeleton v-else height="26px" width="70%" style="margin-top:10px" />
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label"><UiIcon name="calendar" :size="16" /> Upcoming events</p>
          <template v-if="work.loaded">
            <p class="pp-stat__value">{{ upcomingCount }}</p>
            <p class="pp-stat__hint">{{ nextEventHint }}</p>
          </template>
          <UiSkeleton v-else height="26px" width="40%" style="margin-top:10px" />
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label"><UiIcon name="star" :size="16" /> Rating</p>
          <template v-if="work.shop">
            <p class="pp-stat__value">
              <template v-if="work.shop.reviewCount">★ {{ work.shop.rating }}</template>
              <template v-else>New</template>
            </p>
            <p class="pp-stat__hint">
              <router-link to="/provider/reviews" class="dash__link">{{ reviewHint }}</router-link>
            </p>
          </template>
          <template v-else>
            <p class="pp-stat__value">—</p>
            <p class="pp-stat__hint">Appears once your shop is live</p>
          </template>
        </div>
      </section>

      <div class="pp-grid-main dash__grid">
        <div class="dash__col">
          <UiCard>
            <h2 class="pp-section-title">Needs your action</h2>
            <div v-if="!work.loaded" class="dash__todo">
              <UiSkeleton v-for="n in 3" :key="n" height="48px" />
            </div>
            <ul v-else-if="todo.length" class="dash__todo">
              <li v-for="item in todo" :key="item.key">
                <router-link :to="item.to" :class="['todo', `todo--${item.key}`]">
                  <span class="todo__icon" aria-hidden="true"><UiIcon :name="todoIcons[item.key]" :size="18" /></span>
                  <span class="todo__label">{{ item.label }}</span>
                  <UiIcon name="chevron-right" :size="18" class="todo__arrow" />
                </router-link>
              </li>
            </ul>
            <div v-else class="dash__clear">
              <span class="dash__clear-icon" aria-hidden="true"><UiIcon name="check" :size="22" /></span>
              <div>
                <p class="dash__clear-title">All caught up</p>
                <p class="pp-muted">No quotes, orders or payments are waiting for you.</p>
              </div>
            </div>
          </UiCard>

          <UiCard>
            <div class="dash__card-head">
              <h2 class="pp-section-title">Recent orders</h2>
              <router-link to="/provider/orders" class="dash__link">View all</router-link>
            </div>
            <div v-if="!work.loaded" class="dash__todo">
              <UiSkeleton v-for="n in 3" :key="n" height="40px" />
            </div>
            <p v-else-if="!recentOrders.length" class="pp-muted dash__none">
              No orders yet. Orders appear here once customers accept your quotes.
            </p>
            <ul v-else class="recent">
              <li v-for="order in recentOrders" :key="order._id" class="recent__row">
                <div class="recent__main">
                  <p class="recent__number">{{ order.orderNumber || 'Order' }}</p>
                  <p class="pp-muted">{{ customerOf(order) }} · {{ formatDate(order.eventDate) }}</p>
                </div>
                <div class="recent__side">
                  <p class="recent__total">{{ formatRM(order.totalAmount) }}</p>
                  <UiBadge :tone="providerOrderStatus(order.status).tone">{{ providerOrderStatus(order.status).label }}</UiBadge>
                </div>
              </li>
            </ul>
          </UiCard>
        </div>

        <div class="dash__col">
          <UiCard>
            <div class="dash__card-head">
              <h2 class="pp-section-title">Upcoming events</h2>
              <router-link to="/provider/events" class="dash__link">Calendar</router-link>
            </div>
            <div v-if="!work.loaded" class="dash__todo">
              <UiSkeleton v-for="n in 2" :key="n" height="52px" />
            </div>
            <p v-else-if="!upcoming.length" class="pp-muted dash__none">No events booked yet.</p>
            <ul v-else class="events">
              <li v-for="order in upcoming" :key="order._id" class="event">
                <span class="event__date" aria-hidden="true">
                  <span class="event__day">{{ dayOf(order.eventDate) }}</span>
                  <span class="event__month">{{ monthOf(order.eventDate) }}</span>
                </span>
                <div class="event__text">
                  <p class="event__title">{{ order.packageName || 'Catering order' }}</p>
                  <p class="pp-muted">{{ order.numberOfPax || '—' }} guests · {{ order.eventTime || 'Time not set' }}</p>
                </div>
              </li>
            </ul>
          </UiCard>

          <UiCard>
            <h2 class="pp-section-title">Shortcuts</h2>
            <nav class="shortcuts" aria-label="Shortcuts">
              <router-link v-for="link in shortcuts" :key="link.to" :to="link.to" class="shortcut">
                <UiIcon :name="link.icon" :size="18" />
                <span>{{ link.label }}</span>
              </router-link>
            </nav>
          </UiCard>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useProviderWorkStore } from '@/stores/providerWork'
import { formatDate, formatRM } from '@/utils/format.js'
import { providerOrderStatus, revenueTotals, upcomingEvents } from '@/utils/providerWork.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

export default {
  name: 'CateringProviderDashboard',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiSkeleton },
  setup() {
    return { authStore: useAuthStore(), work: useProviderWorkStore() }
  },
  data() {
    return {
      todoIcons: { quotes: 'file-text', confirm: 'bag', verify: 'money', events: 'calendar' },
      shortcuts: [
        { to: '/provider/menu', label: 'Packages & dishes', icon: 'book' },
        { to: '/provider/chat', label: 'Messages', icon: 'chat' },
        { to: '/provider/reports', label: 'Reports', icon: 'chart' },
        { to: '/provider/profile', label: 'Shop profile', icon: 'store' }
      ]
    }
  },
  computed: {
    businessName() {
      const user = this.authStore.user
      return user?.businessName || user?.fullName || user?.username || 'partner'
    },
    shopLink() {
      return this.authStore.user?.id ? `/caterers/${this.authStore.user.id}` : ''
    },
    greeting() {
      const hour = new Date().getHours()
      if (hour < 12) return 'Good morning'
      if (hour < 18) return 'Good afternoon'
      return 'Good evening'
    },
    today() {
      return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    },
    todo() {
      return this.work.items.filter(item => item.count > 0)
    },
    revenue() {
      return revenueTotals(this.work.orders)
    },
    allUpcoming() {
      return upcomingEvents(this.work.orders, new Date(), Infinity)
    },
    upcoming() {
      return this.allUpcoming.slice(0, 4)
    },
    upcomingCount() {
      return this.allUpcoming.length
    },
    nextEventHint() {
      const next = this.allUpcoming[0]
      return next ? `Next: ${formatDate(next.eventDate)}` : 'Nothing booked yet'
    },
    reviewHint() {
      const count = this.work.shop?.reviewCount || 0
      if (!count) return 'No reviews yet'
      return `${count} review${count === 1 ? '' : 's'}`
    },
    recentOrders() {
      return [...this.work.orders]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5)
    }
  },
  mounted() {
    // The layout loads on first visit; coming back to the dashboard refreshes the numbers.
    if (this.work.loaded) this.work.refresh()
  },
  methods: {
    formatDate,
    formatRM,
    providerOrderStatus,
    customerOf(order) {
      return order.customerName || order.userId?.username || 'Customer'
    },
    dayOf(value) {
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? '—' : date.getDate()
    },
    monthOf(value) {
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { month: 'short' })
    }
  }
}
</script>

<style scoped>
.dash__grid {
  margin-top: 20px;
}

.dash__col {
  display: grid;
  gap: 20px;
}

.dash__card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.dash__link {
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.dash__link:hover {
  text-decoration: underline;
}

.dash__todo {
  display: grid;
  gap: 10px;
  list-style: none;
}

.dash__none {
  padding: 8px 0;
}

.todo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
  transition: border-color 0.15s var(--cf-ease), background 0.15s var(--cf-ease);
}

.todo:hover {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.todo:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.todo__icon {
  display: grid;
  flex: none;
  width: 36px;
  height: 36px;
  place-items: center;
  border-radius: var(--cf-radius-sm);
  background: #fef3c7;
  color: #b45309;
}

.todo--events .todo__icon {
  background: #dbeafe;
  color: #1d4ed8;
}

.todo__label {
  flex: 1;
}

.todo__arrow {
  color: var(--cf-muted);
}

.dash__clear {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 0;
}

.dash__clear-icon {
  display: grid;
  flex: none;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 50%;
  background: var(--cf-green-100);
  color: var(--cf-green-700);
}

.dash__clear-title {
  color: var(--cf-ink);
  font-weight: 700;
}

.recent {
  list-style: none;
}

.recent__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--cf-border-soft);
}

.recent__row:first-child {
  border-top: 0;
}

.recent__main {
  min-width: 0;
}

.recent__number {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.recent__side {
  display: grid;
  flex: none;
  justify-items: end;
  gap: 4px;
}

.recent__total {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.events {
  display: grid;
  gap: 12px;
  list-style: none;
}

.event {
  display: flex;
  align-items: center;
  gap: 12px;
}

.event__date {
  display: grid;
  flex: none;
  width: 48px;
  padding: 6px 0;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
  text-align: center;
}

.event__day {
  font-size: var(--cf-text-lg);
  font-weight: 800;
  line-height: 1.1;
}

.event__month {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}

.event__text {
  min-width: 0;
}

.event__title {
  overflow: hidden;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shortcuts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.shortcut {
  display: grid;
  justify-items: start;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.shortcut .ui-icon {
  color: var(--cf-green-700);
}

.shortcut:hover {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.shortcut:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}
</style>
