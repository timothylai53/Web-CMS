<template>
  <div class="list-page">
    <section class="list-hero">
      <div class="cf-container">
        <nav class="crumbs" aria-label="Breadcrumb">
          <RouterLink to="/">Home</RouterLink>
          <UiIcon name="chevron-right" :size="14" />
          <span aria-current="page">Caterers</span>
        </nav>
        <h1 class="cf-h2">Find a caterer</h1>
        <p class="cf-muted">Compare menus, prices and reviews, then request a free quote.</p>
        <SearchBar
          class="list-hero__search"
          variant="compact"
          :initial="searchInitial"
          :navigate="false"
          @search="onSearch"
        />
      </div>
    </section>

    <div class="cf-container list-body">
      <aside class="list-filters" aria-label="Filters">
        <h2 class="list-filters__title">Filters</h2>
        <CatererFilters id-prefix="side" :filters="filters" @change="applyFilters" @clear="clearFilters" />
      </aside>

      <section class="list-results" aria-live="polite">
        <div class="list-toolbar">
          <h2 class="list-toolbar__count">
            <template v-if="state === 'ready'">
              {{ results.length }} caterer{{ results.length === 1 ? '' : 's' }}
              <span v-if="filters.location" class="cf-muted">in “{{ filters.location }}”</span>
              <span v-if="searchDate" class="cf-muted">free on {{ formatDate(searchDate) }}</span>
            </template>
            <template v-else>Caterers</template>
          </h2>
          <div class="list-toolbar__actions">
            <UiButton variant="secondary" size="sm" class="list-toolbar__filter-btn" @click="filtersOpen = true">
              <UiIcon name="menu" :size="16" />
              Filters<span v-if="activeCount"> ({{ activeCount }})</span>
            </UiButton>
            <label class="sort">
              <span class="sort__label">Sort by</span>
              <select :value="sort" class="sort__select" @change="setSort($event.target.value)">
                <option value="rating">Top rated</option>
                <option value="price">Lowest price</option>
                <option value="newest">Newest</option>
              </select>
            </label>
          </div>
        </div>

        <p v-if="state === 'ready' && searchDate && busyCount > 0" class="list-busy">
          {{ busyCount }} more caterer{{ busyCount === 1 ? " isn't" : "s aren't" }} available on {{ formatDate(searchDate) }}.
          <button type="button" class="list-busy__clear" @click="updateQuery({ date: '' })">Show all dates</button>
        </p>

        <div v-if="state === 'loading'" class="results-grid">
          <UiCard v-for="n in 6" :key="n" :padding="false">
            <UiSkeleton height="auto" radius="0" style="aspect-ratio:16/9" />
            <div style="padding:18px;display:grid;gap:10px">
              <UiSkeleton height="20px" width="70%" />
              <UiSkeleton height="14px" width="40%" />
              <UiSkeleton height="14px" width="55%" />
            </div>
          </UiCard>
        </div>
        <UiEmptyState
          v-else-if="state === 'error'"
          icon="x"
          tone="error"
          title="We couldn't load caterers"
          message="Check your connection and try again."
        >
          <UiButton @click="load">Retry</UiButton>
        </UiEmptyState>
        <UiEmptyState
          v-else-if="!results.length"
          icon="search"
          title="No caterers match your filters"
          :message="searchDate ? 'Try another date, a nearby area or fewer guests.' : 'Try a nearby area, fewer guests or a higher price limit.'"
        >
          <UiButton variant="secondary" @click="clearFilters">Clear filters</UiButton>
        </UiEmptyState>
        <div v-else class="results-grid">
          <CatererCard v-for="caterer in results" :key="caterer._id" :caterer="caterer" :query="searchQuery" />
        </div>
      </section>
    </div>

    <UiModal :open="filtersOpen" title="Filters" @close="filtersOpen = false">
      <CatererFilters id-prefix="modal" :filters="filters" @change="applyFilters" @clear="clearFilters" />
      <template #footer>
        <UiButton block @click="filtersOpen = false">
          Show {{ results.length }} caterer{{ results.length === 1 ? '' : 's' }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { catererAPI } from '@/services/api'
import { bookingQuery, filterCaterers, sortCaterers } from '@/utils/caterers.js'
import { dayKeyOf } from '@/utils/availability.js'
import { formatDate } from '@/utils/format.js'
import CatererCard from '@/components/storefront/CatererCard.vue'
import CatererFilters from '@/components/storefront/CatererFilters.vue'
import SearchBar from '@/components/storefront/SearchBar.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const FILTER_KEYS = ['location', 'guests', 'maxPrice', 'minRating']
const SORTS = ['rating', 'price', 'newest']
const text = value => (typeof value === 'string' ? value : '')

export default {
  name: 'CatererListPage',
  components: { CatererCard, CatererFilters, SearchBar, UiButton, UiCard, UiEmptyState, UiIcon, UiModal, UiSkeleton },
  data() {
    return {
      caterers: [],
      state: 'loading',
      filtersOpen: false
    }
  },
  computed: {
    // The URL query is the single source of truth for filters and sort.
    filters() {
      const query = this.$route.query
      return Object.fromEntries(FILTER_KEYS.map(key => [key, text(query[key])]))
    },
    sort() {
      const value = text(this.$route.query.sort)
      return SORTS.includes(value) ? value : 'rating'
    },
    searchInitial() {
      return { location: this.filters.location, guests: this.filters.guests, date: text(this.$route.query.date) }
    },
    searchQuery() {
      return bookingQuery(this.$route.query, dayKeyOf(new Date()))
    },
    searchDate() {
      return this.searchQuery.date || ''
    },
    results() {
      return sortCaterers(filterCaterers(this.caterers, this.filters), this.sort)
    },
    // Caterers hidden only because they aren't free on the searched date
    busyCount() {
      return filterCaterers(this.caterers.map(c => ({ ...c, availableOnDate: undefined })), this.filters).length - this.results.length
    },
    activeCount() {
      return FILTER_KEYS.filter(key => this.filters[key]).length
    }
  },
  watch: {
    searchDate() {
      this.load()
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    formatDate,
    async load() {
      this.state = 'loading'
      try {
        const { data } = await catererAPI.list(this.searchDate ? { date: this.searchDate } : {})
        this.caterers = Array.isArray(data) ? data : data.caterers || []
        this.state = 'ready'
      } catch {
        this.state = 'error'
      }
    },
    updateQuery(changes) {
      const query = { ...this.$route.query, ...changes }
      for (const key of Object.keys(query)) {
        if (query[key] === '' || query[key] === null || query[key] === undefined) delete query[key]
      }
      if (query.sort === 'rating') delete query.sort
      this.$router.replace({ query })
    },
    applyFilters(values) {
      this.updateQuery(Object.fromEntries(FILTER_KEYS.map(key => [key, values[key] || ''])))
    },
    onSearch({ location, date, guests }) {
      this.updateQuery({ location, date, guests })
    },
    setSort(value) {
      this.updateQuery({ sort: value })
    },
    clearFilters() {
      this.updateQuery({ location: '', guests: '', maxPrice: '', minRating: '', date: '' })
    }
  }
}
</script>

<style scoped>
.list-hero {
  padding: 28px 0 32px;
  background: linear-gradient(180deg, var(--cf-green-50) 0%, var(--cf-white) 100%);
  border-bottom: 1px solid var(--cf-border-soft);
}

.list-busy {
  margin: -4px 0 16px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.list-busy__clear {
  border: 0;
  background: none;
  color: var(--cf-green-700);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.crumbs {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.crumbs a:hover {
  color: var(--cf-green-700);
}

.list-hero p {
  margin-top: 4px;
}

.list-hero__search {
  margin-top: 20px;
}

.list-body {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 32px;
  padding-top: 32px;
  padding-bottom: 64px;
}

.list-filters {
  position: sticky;
  top: 92px;
  align-self: start;
  padding: 20px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
}

.list-filters__title {
  margin-bottom: 16px;
  font-size: var(--cf-text-lg);
  font-weight: 700;
}

.list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.list-toolbar__count {
  font-size: var(--cf-text-lg);
  font-weight: 700;
}

.list-toolbar__count .cf-muted {
  font-weight: 500;
}

.list-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.list-toolbar__filter-btn {
  display: none;
}

.sort {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sort__label {
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
  white-space: nowrap;
}

.sort__select {
  min-height: 36px;
  padding: 6px 36px 6px 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 10px center;
  color: var(--cf-ink);
  font-family: var(--cf-font);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  appearance: none;
  cursor: pointer;
}

.sort__select:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.results-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 24px;
}

@media (max-width: 1024px) {
  .list-body {
    grid-template-columns: 1fr;
  }

  .list-filters {
    display: none;
  }

  .list-toolbar__filter-btn {
    display: inline-flex;
  }
}

@media (max-width: 600px) {
  .list-toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .list-toolbar__actions {
    justify-content: space-between;
  }

  .sort__label {
    display: none;
  }
}
</style>
