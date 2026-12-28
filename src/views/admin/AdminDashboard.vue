<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">{{ greeting }}</h1>
        <p class="pp-sub">{{ today }} · Here's what's happening on CaterFlow</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" to="/superadmin/activity">
          <UiIcon name="chart" :size="16" /> Platform activity
        </UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="work.error && !work.stats"
      icon="alert"
      tone="error"
      title="We couldn't load the dashboard"
      :message="work.error"
    >
      <UiButton :loading="work.loading" @click="work.refresh()">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <section class="pp-stats" aria-label="Platform at a glance">
        <div v-for="stat in stats" :key="stat.label" class="pp-stat">
          <p class="pp-stat__label"><UiIcon :name="stat.icon" :size="16" /> {{ stat.label }}</p>
          <template v-if="work.stats">
            <p class="pp-stat__value">{{ stat.value }}</p>
            <p class="pp-stat__hint">{{ stat.hint }}</p>
          </template>
          <UiSkeleton v-else height="26px" width="60%" style="margin-top:10px" />
        </div>
      </section>

      <div class="pp-grid-main adash__grid">
        <div class="adash__col">
          <UiCard>
            <h2 class="pp-section-title">Needs your action</h2>
            <div v-if="!work.stats" class="pp-todo">
              <UiSkeleton v-for="n in 2" :key="n" height="48px" />
            </div>
            <ul v-else-if="todo.length" class="pp-todo">
              <li v-for="item in todo" :key="item.to">
                <router-link :to="item.to" class="pp-todo__item">
                  <span class="pp-todo__icon" aria-hidden="true"><UiIcon :name="item.icon" :size="18" /></span>
                  <span class="pp-todo__label">{{ item.label }}</span>
                  <UiIcon name="chevron-right" :size="18" class="pp-todo__arrow" />
                </router-link>
              </li>
            </ul>
            <div v-else class="pp-clear">
              <span class="pp-clear__icon" aria-hidden="true"><UiIcon name="check" :size="22" /></span>
              <div>
                <p class="pp-clear__title">All caught up</p>
                <p class="pp-muted">No applications or change requests are waiting for review.</p>
              </div>
            </div>
          </UiCard>

          <UiCard>
            <div class="pp-card-head">
              <h2 class="pp-section-title">New applications</h2>
              <router-link to="/superadmin/applications" class="pp-link">View all</router-link>
            </div>
            <div v-if="applications.loading" class="pp-todo">
              <UiSkeleton v-for="n in 2" :key="n" height="44px" />
            </div>
            <p v-else-if="applications.error" class="pp-muted adash__none">
              {{ applications.error }}
              <button type="button" class="pp-text-button" @click="loadApplications">Retry</button>
            </p>
            <p v-else-if="!applications.items.length" class="pp-muted adash__none">No caterers are waiting for approval.</p>
            <ul v-else class="pp-list">
              <li v-for="provider in applications.items" :key="provider._id" class="pp-list__row">
                <div class="pp-list__main">
                  <UiAvatar :src="logoOf(provider)" :name="provider.businessName || provider.fullName" :size="36" shape="rounded" />
                  <div>
                    <p class="pp-list__title">{{ provider.businessName || 'Business name missing' }}</p>
                    <p class="pp-muted">{{ provider.fullName || provider.email }} · Applied {{ formatDate(provider.createdAt) }}</p>
                  </div>
                </div>
                <UiBadge tone="amber">Pending</UiBadge>
              </li>
            </ul>
          </UiCard>
        </div>

        <div class="adash__col">
          <UiCard>
            <div class="pp-card-head">
              <h2 class="pp-section-title">Failed sign-ins</h2>
              <router-link :to="{ path: '/superadmin/sign-ins', query: { result: 'failed' } }" class="pp-link">View all</router-link>
            </div>
            <div v-if="signIns.loading" class="pp-todo">
              <UiSkeleton v-for="n in 3" :key="n" height="36px" />
            </div>
            <p v-else-if="signIns.error" class="pp-muted adash__none">
              {{ signIns.error }}
              <button type="button" class="pp-text-button" @click="loadSignIns">Retry</button>
            </p>
            <p v-else-if="!signIns.items.length" class="pp-muted adash__none">No failed sign-ins recently.</p>
            <ul v-else class="pp-list">
              <li v-for="log in signIns.items" :key="log._id" class="pp-list__row">
                <div class="adash__log">
                  <p class="pp-list__title">{{ log.email || 'Unknown email' }}</p>
                  <p class="pp-muted">{{ log.reason || 'Sign-in failed' }}</p>
                </div>
                <p class="pp-muted pp-nowrap">{{ timeAgo(log.createdAt) }}</p>
              </li>
            </ul>
          </UiCard>

          <UiCard>
            <h2 class="pp-section-title">Shortcuts</h2>
            <nav class="adash__shortcuts" aria-label="Shortcuts">
              <router-link v-for="link in shortcuts" :key="link.to" :to="link.to" class="adash__shortcut">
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
import api, { assetUrl } from '@/services/api'
import { useAdminWorkStore } from '@/stores/adminWork'
import { formatDate, formatRM } from '@/utils/format.js'
import { timeAgo } from '@/utils/adminActivity.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export default {
  name: 'AdminDashboard',
  components: { UiAvatar, UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiSkeleton },
  setup() {
    return { work: useAdminWorkStore() }
  },
  data() {
    return {
      applications: { items: [], loading: true, error: '' },
      signIns: { items: [], loading: true, error: '' },
      shortcuts: [
        { to: '/superadmin/caterers', label: 'Caterers', icon: 'store' },
        { to: '/superadmin/users', label: 'Users', icon: 'users' },
        { to: '/superadmin/activity', label: 'Activity', icon: 'chart' },
        { to: '/superadmin/settings', label: 'Settings', icon: 'settings' }
      ]
    }
  },
  computed: {
    greeting() {
      const hour = new Date().getHours()
      if (hour < 12) return 'Good morning'
      if (hour < 18) return 'Good afternoon'
      return 'Good evening'
    },
    today() {
      return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    },
    stats() {
      const s = this.work.stats || {}
      const toReview = this.work.badges.applications + this.work.badges.changeRequests
      return [
        { label: 'Customers', icon: 'users', value: s.totalCustomers || 0, hint: `${s.activeUsers || 0} active accounts in total` },
        { label: 'Live caterers', icon: 'store', value: s.totalProviders || 0, hint: 'Approved and selling' },
        { label: 'Paid this month', icon: 'money', value: formatRM(s.paidValueThisMonth || 0), hint: 'Across all caterers' },
        { label: 'To review', icon: 'file-text', value: toReview, hint: toReview ? 'Applications and changes' : 'Nothing waiting' }
      ]
    },
    todo() {
      const { applications, changeRequests } = this.work.badges
      return [
        applications && { to: '/superadmin/applications', icon: 'file-text', label: `${plural(applications, 'caterer application')} to review` },
        changeRequests && { to: '/superadmin/change-requests', icon: 'upload', label: `${plural(changeRequests, 'profile change request')} to review` }
      ].filter(Boolean)
    }
  },
  mounted() {
    // The layout loads the numbers on first visit; coming back to the dashboard refreshes them.
    if (this.work.stats) this.work.refresh()
    this.loadApplications()
    this.loadSignIns()
  },
  methods: {
    formatDate,
    timeAgo,
    logoOf(provider) {
      return provider.logo ? assetUrl(provider.logo) : ''
    },
    async loadApplications() {
      this.applications = { items: [], loading: true, error: '' }
      try {
        const { data } = await api.get('/admin/providers/pending')
        this.applications.items = (Array.isArray(data) ? data : []).slice(0, 5)
      } catch (error) {
        this.applications.error = error.response?.data?.message || "We couldn't load new applications."
      } finally {
        this.applications.loading = false
      }
    },
    async loadSignIns() {
      this.signIns = { items: [], loading: true, error: '' }
      try {
        const { data } = await api.get('/admin/logs', { params: { limit: 50 } })
        this.signIns.items = (Array.isArray(data) ? data : []).filter(log => !log.success).slice(0, 5)
      } catch (error) {
        this.signIns.error = error.response?.data?.message || "We couldn't load sign-in activity."
      } finally {
        this.signIns.loading = false
      }
    }
  }
}
</script>

<style scoped>
.adash__grid {
  margin-top: 20px;
}

.adash__col {
  display: grid;
  align-content: start;
  gap: 20px;
}

.adash__none {
  padding: 8px 0;
}

.adash__log {
  min-width: 0;
}

.adash__shortcuts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.adash__shortcut {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.adash__shortcut:hover {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.adash__shortcut:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}
</style>
