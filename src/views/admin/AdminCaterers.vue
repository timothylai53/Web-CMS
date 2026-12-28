<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Caterers</h1>
        <p class="pp-sub">Every approved caterer, with their orders, paid value and rating since they joined.</p>
      </div>
    </header>

    <div class="pp-toolbar">
      <label class="pp-search">
        <span class="cf-sr-only">Search caterers</span>
        <UiIcon name="search" :size="16" />
        <input v-model.trim="search" type="search" placeholder="Search business, owner or email" />
      </label>
      <div class="cat__sort">
        <UiSelect v-model="sort" :options="SORTS" label="Sort by" />
      </div>
      <span class="pp-muted">{{ sorted.length }} {{ sorted.length === 1 ? 'caterer' : 'caterers' }}</span>
    </div>

    <UiEmptyState
      v-if="error && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load the caterers"
      :message="error"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="pp-table-card cat__loading">
      <UiSkeleton v-for="n in 5" :key="n" height="56px" />
    </div>

    <UiEmptyState
      v-else-if="!sorted.length"
      :icon="search ? 'search' : 'store'"
      :title="search ? 'No caterers match your search' : 'No approved caterers yet'"
      :message="search ? 'Try a business name, an owner or an email.' : 'Caterers appear here once you approve their application.'"
    />

    <div v-else v-fit-table class="pp-table-card">
      <table class="pp-table">
        <thead>
          <tr>
            <th scope="col">Caterer</th>
            <th scope="col" class="pp-num">Orders</th>
            <th scope="col" class="pp-num">Paid value</th>
            <th scope="col">Rating</th>
            <th scope="col">Status</th>
            <th scope="col"><span class="cf-sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="caterer in sorted" :key="caterer.id">
            <td data-label="Caterer">
              <div class="cat__who">
                <UiAvatar :src="caterer.logo ? assetUrl(caterer.logo) : ''" :name="caterer.businessName || caterer.fullName" :size="36" shape="rounded" />
                <div class="cat__text">
                  <p class="pp-strong">{{ caterer.businessName || 'Business name missing' }}</p>
                  <p class="pp-muted">{{ caterer.fullName || caterer.email }}</p>
                  <p v-if="caterer.address" class="pp-muted cat__address">{{ caterer.address }}</p>
                </div>
              </div>
            </td>
            <td data-label="Orders" class="pp-num">
              <div>
                <p>{{ caterer.orders }}</p>
                <p class="pp-muted">{{ caterer.paidOrders }} paid</p>
              </div>
            </td>
            <td data-label="Paid value" class="pp-num pp-nowrap">{{ formatRM(caterer.paidValue) }}</td>
            <td data-label="Rating">
              <span v-if="caterer.rating == null" class="pp-muted">{{ ratingText(null) }}</span>
              <UiRating v-else :value="caterer.rating" :count="caterer.reviewCount" />
            </td>
            <td data-label="Status">
              <div class="cat__status">
                <UiBadge :tone="caterer.isActive ? 'green' : 'red'">{{ caterer.isActive ? 'Active' : 'Suspended' }}</UiBadge>
                <p class="pp-muted pp-nowrap">Joined {{ formatDate(caterer.createdAt) }}</p>
              </div>
            </td>
            <td data-label="">
              <div class="pp-row-actions">
                <UiButton size="sm" variant="secondary" :to="`/caterers/${caterer.id}`" target="_blank" rel="noopener">
                  View shop <UiIcon name="external" :size="14" />
                </UiButton>
                <UiButton
                  size="sm"
                  :variant="caterer.isActive ? 'danger' : 'primary'"
                  :loading="busyId === caterer.id"
                  :disabled="Boolean(busyId)"
                  @click="toggle(caterer)"
                >
                  {{ caterer.isActive ? 'Suspend' : 'Reactivate' }}
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import api, { assetUrl } from '@/services/api'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { formatDate, formatRM } from '@/utils/format.js'
import { ratingText } from '@/utils/adminActivity.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiRating from '@/components/ui/UiRating.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'value', label: 'Most paid value' },
  { value: 'orders', label: 'Most orders' },
  { value: 'rating', label: 'Best rated' }
]

const SORTERS = {
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  value: (a, b) => b.paidValue - a.paidValue,
  orders: (a, b) => b.orders - a.orders,
  // Unrated caterers go last; ties go to the one with more reviews
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.reviewCount - a.reviewCount
}

export default {
  name: 'AdminCaterers',
  components: { UiAvatar, UiBadge, UiButton, UiEmptyState, UiIcon, UiRating, UiSelect, UiSkeleton },
  setup() {
    return { confirm: useConfirmStore(), toast: useToastStore() }
  },
  data() {
    return { SORTS, caterers: [], loading: false, loaded: false, error: '', search: '', busyId: '' }
  },
  computed: {
    sort: {
      get() {
        const requested = this.$route.query.sort
        return SORTERS[requested] ? requested : 'newest'
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, sort: value } })
      }
    },
    sorted() {
      const needle = this.search.toLowerCase()
      return this.caterers
        .filter(caterer => !needle || [caterer.businessName, caterer.fullName, caterer.email]
          .some(value => String(value || '').toLowerCase().includes(needle)))
        .sort(SORTERS[this.sort])
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    assetUrl,
    formatDate,
    formatRM,
    ratingText,
    async load() {
      this.loading = true
      try {
        const { data } = await api.get('/admin/caterers')
        this.caterers = Array.isArray(data) ? data : []
        this.error = ''
        this.loaded = true
      } catch (error) {
        this.error = error.response?.data?.message || "We couldn't load the caterers."
        if (this.loaded) this.toast.show(this.error, 'error')
      } finally {
        this.loading = false
      }
    },
    async toggle(caterer) {
      const name = caterer.businessName || 'this caterer'
      const suspending = caterer.isActive
      const ok = await this.confirm.ask(suspending
        ? {
            title: `Suspend ${name}?`,
            message: 'They are signed out, their shop disappears from CaterFlow and they cannot take new orders until you reactivate them.',
            confirmLabel: 'Suspend',
            tone: 'danger'
          }
        : {
            title: `Reactivate ${name}?`,
            message: 'They can sign in again and their shop goes back on CaterFlow.',
            confirmLabel: 'Reactivate'
          })
      if (!ok) return
      this.busyId = caterer.id
      try {
        await api.put(`/admin/users/${caterer.id}/toggle-status`)
        this.toast.show(`${name} is ${suspending ? 'suspended' : 'active again'}.`, 'success')
        await this.load()
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't change this caterer's status. Try again.", 'error')
      } finally {
        this.busyId = ''
      }
    }
  }
}
</script>

<style scoped>
.cat__sort {
  width: 200px;
}

.cat__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.cat__who {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cat__text {
  min-width: 0;
}

.cat__status {
  display: grid;
  justify-items: start;
  gap: 4px;
}

.cat__address {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-table-card--stacked .cat__status {
  justify-items: end;
}

.pp-table-card--stacked .cat__address {
  max-width: none;
  white-space: normal;
}

@media (max-width: 767px) {
  .cat__sort {
    width: 100%;
  }
}
</style>
