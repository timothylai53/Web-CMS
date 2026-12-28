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
    exportToPdf() {
      if (this.exporting) return
      this.exporting = true
      try {
        this.buildPdf()
        this.toast.show('Your PDF report is downloading.', 'success')
      } catch (error) {
        console.error(error)
        this.toast.show("We couldn't make the PDF. Try again.", 'error')
      } finally {
        this.exporting = false
      }
    },
    buildPdf() {
      const doc = new jsPDF()

      const dateRange = this.periodLabel
      
      // Get provider details from auth store
      const authStore = useAuthStore()
      const provider = authStore.currentUser
      
      // Title
      doc.setFontSize(20)
      doc.setFont('helvetica', 'bold')
      doc.text('SALES REPORT', 105, 15, { align: 'center' })
      
      // Provider Details Box
      doc.setFillColor(22, 163, 74)
      doc.rect(14, 22, 182, 18, 'F')
      doc.setFontSize(10)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(255, 255, 255)
      doc.text('PROVIDER DETAILS', 16, 27)
      doc.setFont('helvetica', 'normal')
      doc.text(`Business: ${provider?.businessName || provider?.fullName || 'N/A'}`, 16, 32)
      doc.text(`Email: ${provider?.email || 'N/A'}`, 16, 36)
      doc.text(`Phone: ${provider?.phone || 'N/A'}`, 100, 32)
      doc.text(`Generated: ${new Date().toLocaleDateString('en-MY')} ${new Date().toLocaleTimeString('en-MY')}`, 100, 36)
      
      // Report Info
      doc.setTextColor(0, 0, 0)
      doc.setFontSize(9)
      doc.text(`Report Period: ${dateRange}`, 14, 45)
      
      // Executive Summary Box
      doc.setFillColor(240, 240, 240)
      doc.rect(14, 50, 182, 30, 'F')
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.text('EXECUTIVE SUMMARY', 16, 57)
      
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      const completionRate = this.summary.count > 0 ? ((this.summary.completed / this.summary.count) * 100).toFixed(1) : 0
      doc.text(`Total Orders: ${this.summary.count}`, 16, 63)
      doc.text(`Booked Value: RM ${this.summary.booked.toFixed(2)} (paid RM ${this.summary.paid.toFixed(2)})`, 16, 68)
      doc.text(`Average Order: RM ${this.summary.average.toFixed(2)}`, 16, 73)
      doc.text(`Completed: ${this.summary.completed} (${completionRate}%)`, 16, 78)
      
      let yPos = 90
      
      // Order Status Breakdown
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.text('ORDER STATUS BREAKDOWN', 14, yPos)
      yPos += 7
      
      // Draw table manually
      const statusHeaders = ['Status', 'Count', 'Percentage']
      const colWidths = [80, 50, 50]
      const rowHeight = 8
      
      // Header row
      doc.setFillColor(22, 163, 74)
      doc.rect(14, yPos, 182, rowHeight, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(10)
      doc.setFont('helvetica', 'bold')
      statusHeaders.forEach((header, i) => {
        const x = 14 + colWidths.slice(0, i).reduce((a, b) => a + b, 0)
        doc.text(header, x + 2, yPos + 5.5)
      })
      yPos += rowHeight
      
      // Data rows
      doc.setTextColor(0, 0, 0)
      doc.setFont('helvetica', 'normal')
      this.summary.byStatus.map(row => [row.status, row.count]).forEach(([status, count], index) => {
        const percentage = this.summary.count > 0 ? ((count / this.summary.count) * 100).toFixed(1) : 0
        if (index % 2 === 0) {
          doc.setFillColor(240, 240, 240)
          doc.rect(14, yPos, 182, rowHeight, 'F')
        }
        doc.text(providerOrderStatus(status).label, 16, yPos + 5.5)
        doc.text(count.toString(), 96, yPos + 5.5)
        doc.text(`${percentage}%`, 146, yPos + 5.5)
        yPos += rowHeight
      })
      
      // Table border
      doc.setDrawColor(200, 200, 200)
      doc.rect(14, 97, 182, yPos - 97)
      
      yPos += 10
      
      // Top Packages
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.text('TOP 5 PACKAGES BY REVENUE', 14, yPos)
      yPos += 7
      
      const pkgHeaders = ['Rank', 'Package Name', 'Orders', 'Revenue', 'Avg/Order']
      const pkgColWidths = [20, 70, 25, 35, 32]
      
      // Header
      doc.setFillColor(22, 163, 74)
      doc.rect(14, yPos, 182, rowHeight, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      pkgHeaders.forEach((header, i) => {
        const x = 14 + pkgColWidths.slice(0, i).reduce((a, b) => a + b, 0)
        doc.text(header, x + 2, yPos + 5.5)
      })
      yPos += rowHeight
      
      // Data rows
      doc.setTextColor(0, 0, 0)
      doc.setFont('helvetica', 'normal')
      const startY = yPos
      this.summary.topPackages.forEach((pkg, index) => {
        const avgPerOrder = pkg.count > 0 ? (pkg.revenue / pkg.count).toFixed(2) : 0
        if (index % 2 === 0) {
          doc.setFillColor(240, 240, 240)
          doc.rect(14, yPos, 182, rowHeight, 'F')
        }
        doc.text((index + 1).toString(), 16, yPos + 5.5)
        doc.text(pkg.name.substring(0, 30), 36, yPos + 5.5)
        doc.text(pkg.count.toString(), 108, yPos + 5.5)
        doc.text(`RM ${pkg.revenue.toFixed(2)}`, 119, yPos + 5.5)
        doc.text(`RM ${avgPerOrder}`, 156, yPos + 5.5)
        yPos += rowHeight
      })
      
      // Table border
      doc.setDrawColor(200, 200, 200)
      doc.rect(14, startY - rowHeight, 182, (this.summary.topPackages.length + 1) * rowHeight)
      
      // New page for detailed orders
      doc.addPage()
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.text('DETAILED ORDER LIST', 105, 15, { align: 'center' })
      
      yPos = 25
      const orderHeaders = ['Order #', 'Date', 'Package', 'Customer', 'Pax', 'Amount', 'Status']
      const orderColWidths = [28, 22, 38, 32, 15, 25, 22]
      
      // Header
      doc.setFillColor(22, 163, 74)
      doc.rect(14, yPos, 182, rowHeight, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(9)
      doc.setFont('helvetica', 'bold')
      orderHeaders.forEach((header, i) => {
        const x = 14 + orderColWidths.slice(0, i).reduce((a, b) => a + b, 0)
        doc.text(header, x + 1, yPos + 5.5)
      })
      yPos += rowHeight
      
      // Data rows
      doc.setTextColor(0, 0, 0)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      this.filteredOrders.forEach((order, index) => {
        // Add new page if needed
        if (yPos > 270) {
          doc.addPage()
          yPos = 20
          // Repeat header
          doc.setFillColor(22, 163, 74)
          doc.rect(14, yPos, 182, rowHeight, 'F')
          doc.setTextColor(255, 255, 255)
          doc.setFontSize(9)
          doc.setFont('helvetica', 'bold')
          orderHeaders.forEach((header, i) => {
            const x = 14 + orderColWidths.slice(0, i).reduce((a, b) => a + b, 0)
            doc.text(header, x + 1, yPos + 5.5)
          })
          yPos += rowHeight
          doc.setTextColor(0, 0, 0)
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(8)
        }
        
        if (index % 2 === 0) {
          doc.setFillColor(240, 240, 240)
          doc.rect(14, yPos, 182, rowHeight, 'F')
        }
        
        doc.text(orderRef(order), 15, yPos + 5.5)
        doc.text(formatDate(order.eventDate || order.createdAt), 43, yPos + 5.5)
        doc.text((order.packageName || 'N/A').substring(0, 14), 66, yPos + 5.5)
        doc.text((order.customerName || '').substring(0, 11), 105, yPos + 5.5)
        doc.text((order.numberOfPax || 0).toString(), 138, yPos + 5.5)
        doc.text(`${Number(order.totalAmount || 0).toFixed(0)}`, 154, yPos + 5.5)
        doc.text(providerOrderStatus(order.status).label, 173, yPos + 5.5)
        
        yPos += rowHeight
      })
      
      // Footer with page numbers
      const pageCount = doc.internal.getNumberOfPages()
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i)
        doc.setFontSize(8)
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(100, 100, 100)
        doc.text(`Page ${i} of ${pageCount}`, 105, 290, { align: 'center' })
      }
      
      // Save PDF
      const filename = `Sales_Report_${dateInputValue(new Date())}.pdf`
      doc.save(filename)
    }
,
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
