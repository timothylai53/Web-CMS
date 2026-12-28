<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Platform activity</h1>
        <p class="pp-sub">Orders, paid value and reviews across every caterer on CaterFlow.</p>
      </div>
    </header>

    <UiTabs v-model="range" :tabs="RANGES" label="Time range" />

    <UiEmptyState
      v-if="error && !data"
      icon="alert"
      tone="error"
      title="We couldn't load platform activity"
      :message="error"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <section class="pp-stats act__stats" aria-label="Totals for the selected range">
        <div v-for="stat in stats" :key="stat.label" class="pp-stat">
          <p class="pp-stat__label"><UiIcon :name="stat.icon" :size="16" /> {{ stat.label }}</p>
          <template v-if="data">
            <p class="pp-stat__value">{{ stat.value }}</p>
            <p class="pp-stat__hint">{{ stat.hint }}</p>
          </template>
          <UiSkeleton v-else height="26px" width="60%" style="margin-top:10px" />
        </div>
      </section>

      <div class="pp-grid-main act__grid">
        <div class="act__col">
          <UiCard>
            <div class="pp-card-head">
              <h2 class="pp-section-title">Paid value, last 6 months</h2>
              <span class="pp-muted">{{ data ? `${formatRM(sixMonthTotal)} in total` : '' }}</span>
            </div>
            <UiSkeleton v-if="!data" height="200px" />
            <template v-else>
              <ol class="chart" aria-hidden="true">
                <li v-for="(month, index) in data.monthly" :key="month.month" class="chart__col">
                  <span class="chart__value">{{ month.paidValue ? compactRM(month.paidValue) : '—' }}</span>
                  <span class="chart__track">
                    <span :class="['chart__bar', { 'is-current': index === data.monthly.length - 1 }]" :style="{ height: `${Math.max(heights[index], month.paidValue ? 3 : 0)}%` }"></span>
                  </span>
                  <span class="chart__label">{{ monthLabel(month.month) }}</span>
                </li>
              </ol>
              <table class="cf-sr-only">
                <caption>Paid value per month</caption>
                <tr v-for="month in data.monthly" :key="month.month">
                  <th scope="row">{{ monthLabel(month.month) }} {{ month.month.slice(0, 4) }}</th>
                  <td>{{ formatRM(month.paidValue) }}, {{ month.paidOrders }} paid orders</td>
                </tr>
              </table>
            </template>
          </UiCard>

          <UiCard>
            <h2 class="pp-section-title">Latest orders</h2>
            <UiSkeleton v-if="!data" height="160px" />
            <p v-else-if="!data.recentOrders.length" class="pp-muted act__none">No orders yet.</p>
            <ul v-else class="pp-list">
              <li v-for="order in data.recentOrders" :key="order.id" class="pp-list__row">
                <div class="act__order">
                  <p class="pp-list__title">{{ order.orderNumber || 'Order' }}</p>
                  <p class="pp-muted">
                    <router-link :to="`/caterers/${order.catererId}`" class="act__caterer">{{ order.businessName }}</router-link>
                    · {{ order.customerName || 'Customer' }} · {{ formatDate(order.createdAt) }}
                  </p>
                </div>
                <div class="pp-list__side">
                  <p class="pp-list__title">{{ formatRM(order.totalAmount) }}</p>
                  <div class="act__badges">
                    <UiBadge :tone="orderStatus(order.status).tone">{{ orderStatus(order.status).label }}</UiBadge>
                    <UiBadge :tone="paymentStatus(order.paymentStatus).tone">{{ paymentStatus(order.paymentStatus).label }}</UiBadge>
                  </div>
                </div>
              </li>
            </ul>
          </UiCard>
        </div>

        <div class="act__col">
          <UiCard>
            <h2 class="pp-section-title">Top caterers</h2>
            <UiSkeleton v-if="!data" height="160px" />
            <p v-else-if="!data.topCaterers.length" class="pp-muted act__none">No paid orders in this range.</p>
            <ol v-else class="pp-list">
              <li v-for="(caterer, index) in data.topCaterers" :key="caterer.id" class="pp-list__row">
                <div class="pp-list__main">
                  <span class="act__rank">{{ index + 1 }}</span>
                  <UiAvatar :src="caterer.logo ? assetUrl(caterer.logo) : ''" :name="caterer.businessName" :size="32" shape="rounded" />
                  <div>
                    <router-link :to="`/caterers/${caterer.id}`" class="pp-list__title act__caterer">{{ caterer.businessName }}</router-link>
                    <p class="pp-muted">
                      <strong class="act__value">{{ formatRM(caterer.paidValue) }}</strong>
                      · {{ caterer.paidOrders }} paid {{ caterer.paidOrders === 1 ? 'order' : 'orders' }}
                    </p>
                  </div>
                </div>
              </li>
            </ol>
          </UiCard>

          <UiCard>
            <h2 class="pp-section-title">Orders by status</h2>
            <UiSkeleton v-if="!data" height="120px" />
            <p v-else-if="!data.byStatus.length" class="pp-muted act__none">No orders in this range.</p>
            <ul v-else class="bars">
              <li v-for="row in statusRows" :key="row.status">
                <div class="bars__label">
                  <span>{{ orderStatus(row.status).label }}</span>
                  <span class="pp-muted">{{ row.count }} · {{ row.percent }}%</span>
                </div>
                <div class="bars__track" aria-hidden="true">
                  <div :class="['bars__fill', `bars__fill--${orderStatus(row.status).tone}`]" :style="{ width: `${row.percent}%` }"></div>
                </div>
              </li>
            </ul>
          </UiCard>

          <UiCard>
            <h2 class="pp-section-title">Latest reviews</h2>
            <UiSkeleton v-if="!data" height="160px" />
            <p v-else-if="!data.recentReviews.length" class="pp-muted act__none">No reviews yet.</p>
            <ul v-else class="act__reviews">
              <li v-for="review in data.recentReviews" :key="review.id" class="act__review">
                <div class="act__review-head">
                  <UiRating :value="review.rating" />
                  <span class="pp-muted">{{ formatDate(review.createdAt) }}</span>
                </div>
                <p v-if="review.comment" class="act__comment">“{{ review.comment }}”</p>
                <p class="pp-muted">
                  {{ review.customerName || 'Customer' }} on
                  <router-link :to="`/caterers/${review.catererId}`" class="act__caterer">{{ review.businessName }}</router-link>
                </p>
              </li>
            </ul>
          </UiCard>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import api, { assetUrl } from '@/services/api'
import { useToastStore } from '@/stores/toast'
import { formatDate, formatRM } from '@/utils/format.js'
import { orderStatus, paymentStatus } from '@/utils/statusLabels.js'
import { barHeights, compactRM, monthLabel, RANGES, ratingText } from '@/utils/adminActivity.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiRating from '@/components/ui/UiRating.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'

export default {
  name: 'AdminActivity',
  components: { UiAvatar, UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiRating, UiSkeleton, UiTabs },
  setup() {
    return { toast: useToastStore() }
  },
  data() {
    return { RANGES, data: null, loading: false, error: '', requestId: 0 }
  },
  computed: {
    range: {
      get() {
        const requested = this.$route.query.range
        return RANGES.some(option => option.value === requested) ? requested : '30d'
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, range: value } })
      }
    },
    rangeLabel() {
      return RANGES.find(option => option.value === this.range).label.toLowerCase()
    },
    stats() {
      const t = this.data?.totals || {}
      return [
        { label: 'Paid value', icon: 'money', value: formatRM(t.paidValue || 0), hint: this.rangeLabel },
        { label: 'Paid orders', icon: 'bag', value: t.paidOrders || 0, hint: `${t.orders || 0} orders placed in total` },
        { label: 'Average order', icon: 'trending', value: formatRM(t.averageOrder || 0), hint: 'Per paid order' },
        {
          label: 'Average rating',
          icon: 'star',
          value: t.reviews ? `★ ${ratingText(t.averageRating)}` : '—',
          hint: t.reviews ? `${t.reviews} new ${t.reviews === 1 ? 'review' : 'reviews'}` : 'No reviews in this range'
        }
      ]
    },
    heights() {
      return barHeights(this.data?.monthly)
    },
    sixMonthTotal() {
      return (this.data?.monthly || []).reduce((sum, month) => sum + month.paidValue, 0)
    },
    statusRows() {
      const rows = this.data?.byStatus || []
      const total = rows.reduce((sum, row) => sum + row.count, 0)
      return rows.map(row => ({ ...row, percent: total ? Math.round((row.count / total) * 100) : 0 }))
    }
  },
  watch: {
    range() {
      this.load()
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    assetUrl,
    compactRM,
    formatDate,
    formatRM,
    monthLabel,
    orderStatus,
    paymentStatus,
    async load() {
      // Only the latest range's answer is shown, even if an older request finishes later
      const requestId = ++this.requestId
      this.loading = true
      try {
        const { data } = await api.get('/admin/activity', { params: { range: this.range } })
        if (requestId !== this.requestId) return
        this.data = data
        this.error = ''
      } catch (error) {
        if (requestId !== this.requestId) return
        this.error = error.response?.data?.message || "We couldn't load platform activity."
        if (this.data) this.toast.show(this.error, 'error')
      } finally {
        if (requestId === this.requestId) this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.act__stats {
  margin-top: 16px;
}

.act__grid {
  margin-top: 20px;
}

.act__col {
  display: grid;
  align-content: start;
  gap: 20px;
}

.act__none {
  padding: 8px 0;
}

.chart {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  height: 220px;
  margin-top: 16px;
  list-style: none;
}

.chart__col {
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 6px;
  min-width: 0;
  text-align: center;
}

.chart__value {
  overflow: hidden;
  color: var(--cf-ink);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chart__track {
  display: flex;
  align-items: flex-end;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
}

.chart__bar {
  width: 100%;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-green-100);
  transition: height 0.3s var(--cf-ease);
}

.chart__bar.is-current {
  background: var(--cf-green-600);
}

.chart__label {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 600;
}

.act__order {
  min-width: 0;
}

.act__badges {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}

.act__caterer {
  color: inherit;
  font-weight: 600;
  text-decoration: none;
}

.act__caterer:hover {
  color: var(--cf-green-700);
  text-decoration: underline;
}

.act__caterer:focus-visible {
  border-radius: 4px;
  outline: none;
  box-shadow: var(--cf-focus);
}

.act__value {
  color: var(--cf-ink);
  font-weight: 700;
}

.act__rank {
  display: grid;
  flex: none;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: var(--cf-surface);
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
}

.bars {
  display: grid;
  gap: 14px;
  list-style: none;
}

.bars__label {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.bars__track {
  height: 8px;
  overflow: hidden;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-surface);
}

.bars__fill {
  height: 100%;
  border-radius: inherit;
  background: var(--cf-green-600);
}

.bars__fill--amber { background: #f59e0b; }
.bars__fill--blue { background: #3b82f6; }
.bars__fill--red { background: var(--cf-danger); }

.act__reviews {
  display: grid;
  gap: 14px;
  list-style: none;
}

.act__review {
  display: grid;
  gap: 4px;
  padding-top: 14px;
  border-top: 1px solid var(--cf-border-soft);
}

.act__review:first-child {
  padding-top: 0;
  border-top: 0;
}

.act__review-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.act__comment {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

@media (max-width: 480px) {
  .chart {
    gap: 6px;
    height: 180px;
  }

  .chart__value {
    font-size: 10px;
  }
}
</style>
