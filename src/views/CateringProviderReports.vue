<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Reports</h1>
        <p class="pp-sub">Sales, order volume and your best packages for any period. Orders are dated by their event day.</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" :disabled="!filteredOrders.length" @click="exportToCSV"><UiIcon name="download" :size="16" /> CSV</UiButton>
        <UiButton variant="secondary" :disabled="!filteredOrders.length" :loading="exporting" @click="exportToPdf"><UiIcon name="file-text" :size="16" /> PDF</UiButton>
      </div>
    </header>

    <UiCard class="range">
      <div class="range__presets" role="group" aria-label="Quick periods">
        <button
          v-for="preset in presets"
          :key="preset.value"
          type="button"
          :class="['range__chip', { 'range__chip--on': activePreset === preset.value }]"
          :aria-pressed="activePreset === preset.value ? 'true' : 'false'"
          @click="applyPreset(preset.value)"
        >
          {{ preset.label }}
        </button>
      </div>
      <div class="range__dates">
        <UiInput v-model="dateFrom" type="date" label="From" :max="dateTo || undefined" />
        <UiInput v-model="dateTo" type="date" label="To" :min="dateFrom || undefined" />
      </div>
    </UiCard>

    <UiEmptyState
      v-if="work.error && !work.loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your orders"
      :message="work.error"
    >
      <UiButton :loading="work.loading" @click="work.refresh()">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <div class="pp-stats">
        <div class="pp-stat">
          <p class="pp-stat__label">Booked value</p>
          <p class="pp-stat__value">{{ loaded ? formatRM(summary.booked) : '–' }}</p>
          <p class="pp-stat__hint">All orders except cancelled</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Paid</p>
          <p class="pp-stat__value">{{ loaded ? formatRM(summary.paid) : '–' }}</p>
          <p class="pp-stat__hint">{{ loaded ? `${formatRM(Math.max(0, summary.booked - summary.paid))} still to collect` : '' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Orders</p>
          <p class="pp-stat__value">{{ loaded ? summary.count : '–' }}</p>
          <p class="pp-stat__hint">{{ loaded ? `${summary.completed} completed` : '' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Average order</p>
          <p class="pp-stat__value">{{ loaded ? formatRM(summary.average) : '–' }}</p>
        </div>
      </div>

      <div class="pp-grid-2 reports__split">
        <UiCard>
          <h2 class="pp-section-title">Orders by status</h2>
          <UiSkeleton v-if="!loaded" height="120px" />
          <ul v-else-if="summary.byStatus.length" class="bars">
            <li v-for="row in summary.byStatus" :key="row.status" class="bars__row">
              <div class="bars__label">
                <span>{{ providerOrderStatus(row.status).label }}</span>
                <span class="pp-muted">{{ row.count }} · {{ row.percent }}%</span>
              </div>
              <div class="bars__track" aria-hidden="true">
                <div :class="['bars__fill', `bars__fill--${providerOrderStatus(row.status).tone}`]" :style="{ width: `${row.percent}%` }"></div>
              </div>
            </li>
          </ul>
          <p v-else class="pp-muted reports__none">No orders in this period.</p>
        </UiCard>

        <UiCard>
          <h2 class="pp-section-title">Top packages</h2>
          <UiSkeleton v-if="!loaded" height="120px" />
          <ol v-else-if="summary.topPackages.length" class="top">
            <li v-for="(item, index) in summary.topPackages" :key="item.name" class="top__row">
              <span class="top__rank">{{ index + 1 }}</span>
              <span class="top__name">
                <span class="pp-strong">{{ item.name }}</span>
                <span class="pp-muted">{{ item.count }} {{ item.count === 1 ? 'order' : 'orders' }}</span>
              </span>
              <span class="pp-strong pp-nowrap">{{ formatRM(item.revenue) }}</span>
            </li>
          </ol>
          <p v-else class="pp-muted reports__none">No package sales in this period.</p>
        </UiCard>
      </div>

      <h2 class="pp-section-title">Orders in this period</h2>
      <div v-if="!loaded" class="pp-table-card reports__loading">
        <UiSkeleton v-for="n in 4" :key="n" height="44px" />
      </div>
      <UiEmptyState
        v-else-if="!filteredOrders.length"
        icon="chart"
        title="No orders in this period"
        message="Pick a wider range, or choose All time."
      >
        <UiButton variant="secondary" @click="applyPreset('all')">Show all time</UiButton>
      </UiEmptyState>
      <div v-else v-fit-table class="pp-table-card">
        <table class="pp-table">
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Event date</th>
              <th scope="col">Customer</th>
              <th scope="col">Package</th>
              <th scope="col" class="pp-num">Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in filteredOrders" :key="order._id">
              <td data-label="Order" class="pp-strong pp-nowrap">{{ orderRef(order) }}</td>
              <td data-label="Event date" class="pp-nowrap">{{ formatDate(order.eventDate || order.createdAt) }}</td>
              <td data-label="Customer">{{ order.customerName || '—' }}</td>
              <td data-label="Package">{{ order.packageName || 'Package removed' }}</td>
              <td data-label="Amount" class="pp-num pp-strong">{{ formatRM(order.totalAmount) }}</td>
              <td data-label="Status">
                <div class="reports__badges">
                  <UiBadge :tone="providerOrderStatus(order.status).tone">{{ providerOrderStatus(order.status).label }}</UiBadge>
                  <UiBadge :tone="paymentStatus(order.paymentStatus).tone">{{ paymentStatus(order.paymentStatus).label }}</UiBadge>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useProviderWorkStore } from '@/stores/providerWork'
import jsPDF from 'jspdf'
import { providerOrderStatus } from '@/utils/providerWork.js'
import { paymentStatus } from '@/utils/statusLabels.js'
import { formatDate, formatRM } from '@/utils/format.js'
import { dateInputValue, ordersInRange, reportSummary, ordersToCsv, orderRef } from '@/utils/providerReports.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const PRESETS = [
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' }
]

function presetRange(value, now = new Date()) {
  if (value === 'all') return { from: '', to: '' }
  if (value === 'month') return { from: dateInputValue(new Date(now.getFullYear(), now.getMonth(), 1)), to: dateInputValue(now) }
  if (value === 'year') return { from: dateInputValue(new Date(now.getFullYear(), 0, 1)), to: dateInputValue(now) }
  const start = new Date(now)
  start.setDate(now.getDate() - 30)
  return { from: dateInputValue(start), to: dateInputValue(now) }
}

export default {
  name: 'CateringProviderReports',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiSkeleton },
  setup() {
    return { work: useProviderWorkStore(), toast: useToastStore() }
  },
  data() {
    const { from, to } = presetRange('30d')
    return {
      dateFrom: from,
      dateTo: to,
      exporting: false,
      presets: PRESETS
    }
  },
  computed: {
    loaded() {
      return this.work.loaded
    },
    filteredOrders() {
      return ordersInRange(this.work.orders, this.dateFrom, this.dateTo)
        .slice()
        .sort((a, b) => new Date(b.eventDate || b.createdAt) - new Date(a.eventDate || a.createdAt))
    },
    summary() {
      return reportSummary(this.filteredOrders)
    },
    activePreset() {
      return PRESETS.find(p => {
        const range = presetRange(p.value)
        return range.from === this.dateFrom && range.to === this.dateTo
      })?.value || ''
    },
    periodLabel() {
      if (!this.dateFrom && !this.dateTo) return 'All time'
      if (!this.dateFrom) return `Up to ${formatDate(this.dateTo)}`
      if (!this.dateTo) return `From ${formatDate(this.dateFrom)}`
      return `${formatDate(this.dateFrom)} to ${formatDate(this.dateTo)}`
    }
  },
  mounted() {
    if (this.work.loaded) this.work.refresh()
  },
  methods: {
    formatDate,
    formatRM,
    orderRef,
    paymentStatus,
    providerOrderStatus,
    applyPreset(value) {
      const { from, to } = presetRange(value)
      this.dateFrom = from
      this.dateTo = to
    },
    async exportToPdf() {
      if (this.exporting) return
      this.exporting = true
      try {
        await this.buildPdf()
        this.toast.show('Your PDF report is downloading.', 'success')
      } catch (error) {
        console.error(error)
        this.toast.show("We couldn't make the PDF. Try again.", 'error')
      } finally {
        this.exporting = false
      }
    },
    // jsPDF is loaded only when a report is asked for
    async buildPdf() {
      const [{ jsPDF }, { default: autoTable }, { buildSalesReportPdf }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
        import('@/utils/pdf/salesReportPdf.js')
      ])
      const provider = useAuthStore().currentUser || {}
      buildSalesReportPdf({ jsPDF, autoTable }, {
        caterer: { name: provider.businessName || provider.fullName || 'Your business', email: provider.email, phone: provider.phone },
        periodLabel: this.periodLabel,
        generatedAt: new Date(),
        summary: this.summary,
        orders: this.filteredOrders
      }).save(`Sales_Report_${dateInputValue(new Date())}.pdf`)
    },
    exportToCSV() {
      if (!this.filteredOrders.length) return
      const blob = new Blob([ordersToCsv(this.filteredOrders)], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Sales_Report_${dateInputValue(new Date())}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      this.toast.show(`Downloaded ${this.filteredOrders.length} ${this.filteredOrders.length === 1 ? 'order' : 'orders'} as CSV.`, 'success')
    }
  }
}
</script>

<style scoped>
.range {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.range__presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.range__chip {
  padding: 8px 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-pill);
  background: var(--cf-white);
  color: var(--cf-text);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.range__chip:hover {
  border-color: var(--cf-green-600);
}

.range__chip--on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
}

.range__chip:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.range__dates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 170px));
  gap: 12px;
}

.reports__split {
  align-items: start;
}

.reports__none {
  font-size: var(--cf-text-sm);
}

.reports__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.reports__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.bars {
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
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

.top {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.top__row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  font-size: var(--cf-text-sm);
}

.top__row + .top__row {
  border-top: 1px solid var(--cf-border-soft);
}

.top__rank {
  display: grid;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 50%;
  background: var(--cf-green-50);
  color: var(--cf-green-700);
  font-weight: 800;
}

.top__name {
  display: grid;
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 560px) {
  .range__dates {
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
