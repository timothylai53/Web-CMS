<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Sign-in activity</h1>
        <p class="pp-sub">The latest 200 sign-in attempts. Clean up in Settings removes records older than 30 days.</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" :loading="loading" @click="load">Refresh</UiButton>
      </div>
    </header>

    <UiTabs v-model="result" :tabs="tabs" label="Filter sign-ins by result" />

    <div class="pp-toolbar">
      <label class="pp-search">
        <span class="cf-sr-only">Search by email</span>
        <UiIcon name="search" :size="16" />
        <input v-model="search" type="search" placeholder="Search by email" />
      </label>
      <span class="pp-muted">{{ shown.length }} {{ shown.length === 1 ? 'attempt' : 'attempts' }}</span>
    </div>

    <UiEmptyState
      v-if="error && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load the sign-in activity"
      :message="error"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="pp-table-card signins__loading">
      <UiSkeleton v-for="n in 6" :key="n" height="40px" />
    </div>

    <UiEmptyState
      v-else-if="!shown.length"
      :icon="search ? 'search' : 'shield'"
      :title="emptyTitle"
      :message="search ? 'Try another email address.' : 'Sign-in attempts are recorded here as they happen.'"
    />

    <div v-else class="pp-table-card">
      <table class="pp-table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">Result</th>
            <th scope="col">IP address</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="log in shown" :key="log._id">
            <td data-label="Time" class="pp-nowrap">
              <div>
                <p>{{ timeAgo(log.createdAt) }}</p>
                <p class="pp-muted">{{ exactTime(log.createdAt) }}</p>
              </div>
            </td>
            <td data-label="Email" class="signins__email">{{ log.email || '—' }}</td>
            <td data-label="Role">{{ log.role ? roleLabel(log.role) : '—' }}</td>
            <td data-label="Result">
              <div class="signins__result">
                <UiBadge :tone="log.success ? 'green' : 'red'">{{ log.success ? 'Signed in' : 'Failed' }}</UiBadge>
                <p v-if="!log.success && log.reason" class="pp-muted">{{ log.reason }}</p>
              </div>
            </td>
            <td data-label="IP address" class="pp-nowrap">{{ log.ip || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import api from '@/services/api'
import { useToastStore } from '@/stores/toast'
import { timeAgo } from '@/utils/adminActivity.js'
import { filterSignIns, roleLabel, SIGN_IN_TABS } from '@/utils/adminPeople.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'

const EMPTY_TITLES = { all: 'No sign-in attempts yet', failed: 'No failed sign-ins', success: 'No successful sign-ins yet' }

export default {
  name: 'AdminSignIns',
  components: { UiBadge, UiButton, UiEmptyState, UiIcon, UiSkeleton, UiTabs },
  setup() {
    return { toast: useToastStore() }
  },
  data() {
    return { logs: [], loading: false, loaded: false, error: '', search: '' }
  },
  computed: {
    result: {
      get() {
        const requested = this.$route.query.result
        return SIGN_IN_TABS.some(tab => tab.value === requested) ? requested : 'all'
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, result: value === 'all' ? undefined : value } })
      }
    },
    tabs() {
      if (!this.loaded) return SIGN_IN_TABS
      return SIGN_IN_TABS.map(tab => ({ ...tab, count: filterSignIns(this.logs, { result: tab.value }).length }))
    },
    shown() {
      return filterSignIns(this.logs, { result: this.result, search: this.search })
    },
    emptyTitle() {
      return this.search ? 'No sign-ins match this email' : EMPTY_TITLES[this.result]
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    roleLabel,
    timeAgo,
    exactTime(value) {
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
    },
    async load() {
      this.loading = true
      try {
        const { data } = await api.get('/admin/logs', { params: { limit: 200 } })
        this.logs = Array.isArray(data) ? data : []
        this.error = ''
        this.loaded = true
      } catch (error) {
        this.error = error.response?.data?.message || "We couldn't load the sign-in activity."
        if (this.loaded) this.toast.show(this.error, 'error')
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.signins__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.signins__email {
  overflow-wrap: anywhere;
}

.signins__result {
  display: grid;
  justify-items: start;
  gap: 4px;
}

@media (max-width: 767px) {
  .signins__result {
    justify-items: end;
  }
}
</style>
