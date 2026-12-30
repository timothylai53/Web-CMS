<template>
  <div class="cf-container cf-page">
    <header class="page-head">
      <div>
        <h1 class="page-head__title">My quotations</h1>
        <p class="page-head__sub">Compare the quotes caterers send you, then accept one to book.</p>
      </div>
      <UiButton variant="secondary" to="/caterers">Request another quote</UiButton>
    </header>

    <div class="tabs" role="tablist" aria-label="Quotation status">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-selected="activeTab === tab.id ? 'true' : 'false'"
        :class="['tabs__tab', { 'is-active': activeTab === tab.id }]"
        @click="activeTab = tab.id"
      >
        {{ tab.label }} <span class="tabs__count">{{ counts[tab.id] }}</span>
      </button>
    </div>

    <div v-if="loading && !quotations.length" class="list">
      <UiCard v-for="n in 3" :key="n">
        <UiSkeleton height="14px" width="30%" />
        <UiSkeleton height="20px" width="60%" style="margin-top:12px" />
        <UiSkeleton height="14px" width="80%" style="margin-top:12px" />
      </UiCard>
    </div>

    <UiEmptyState
      v-else-if="loadError && !quotations.length"
      icon="x"
      tone="error"
      title="We couldn't load your quotations"
      message="Check your connection and try again."
    >
      <UiButton @click="load">Retry</UiButton>
    </UiEmptyState>

    <UiEmptyState
      v-else-if="!visibleQuotations.length"
      icon="file-text"
      :title="emptyCopy.title"
      :message="emptyCopy.message"
    >
      <UiButton v-if="!quotations.length" to="/caterers">Find a caterer</UiButton>
    </UiEmptyState>

    <ul v-else class="list">
      <li v-for="quotation in pagedItems" :key="quotation._id">
        <UiCard :class="['quote', { 'quote--action': isQuoted(quotation) }]">
          <div class="quote__top">
            <span class="quote__number">{{ quotation.quotationId || 'New request' }}</span>
            <UiBadge :tone="badgeOf(quotation).tone">{{ badgeOf(quotation).label }}</UiBadge>
          </div>

          <h2 class="quote__caterer">{{ providerName(quotation) }}</h2>
          <p class="quote__package">{{ packageName(quotation) }}</p>

          <dl class="quote__facts">
            <div>
              <dt>Event date</dt>
              <dd>{{ formatDate(quotation.eventDate) }}</dd>
            </div>
            <div>
              <dt>Guests</dt>
              <dd>{{ quotation.numberOfGuests }}</dd>
            </div>
            <div>
              <dt>{{ hasQuote(quotation) ? 'Quoted total' : 'Requested' }}</dt>
              <dd :class="{ quote__total: hasQuote(quotation) }">
                {{ hasQuote(quotation) ? formatRM(quotation.quotedAmount) : formatDate(quotation.createdAt) }}
              </dd>
            </div>
          </dl>

          <p v-if="tabOf(quotation) === 'awaiting'" class="quote__hint">
            The caterer usually replies within 24 hours.
          </p>
          <p v-else-if="dueOf(quotation)" :class="['quote__hint', { 'quote__hint--expired': dueOf(quotation).overdue }]">
            {{ dueOf(quotation).text }}<template v-if="dueOf(quotation).overdue">. Ask the caterer to send it again.</template>
          </p>
          <p v-else-if="expiryOf(quotation).text" :class="['quote__hint', { 'quote__hint--expired': expiryOf(quotation).expired }]">
            {{ expiryOf(quotation).text }}<template v-if="expiryOf(quotation).expired">. Message the caterer for an updated quote.</template>
          </p>

          <div class="quote__actions">
            <UiButton variant="secondary" size="sm" @click="selected = quotation">View details</UiButton>
            <template v-if="isQuoted(quotation)">
              <UiButton variant="ghost" size="sm" @click="confirmAction = { type: 'reject', quotation }">Decline</UiButton>
              <UiButton v-if="!expiryOf(quotation).expired" size="sm" @click="confirmAction = { type: 'accept', quotation }">Accept quote</UiButton>
            </template>
            <template v-else-if="quotation.status === 'accepted'">
              <span v-if="orderFor(quotation)" class="quote__paid">
                Booked · <router-link to="/orders" class="quote__link">View order</router-link>
              </span>
              <span v-else-if="bookingCancelled(quotation)" class="quote__paid quote__paid--off">
                Booking cancelled · request a new quote to book again
              </span>
              <UiButton v-else-if="!dueOf(quotation)?.overdue" size="sm" @click="payNow(quotation)">Pay now</UiButton>
            </template>
          </div>
        </UiCard>
      </li>
    </ul>
    <div v-if="moreLabel" class="cf-more">
      <UiButton variant="secondary" @click="shown += pageSize">{{ moreLabel }}</UiButton>
    </div>

    <UiModal :open="Boolean(selected)" :title="selected ? `Quotation ${selected.quotationId || ''}`.trim() : ''" width="640px" @close="selected = null">
      <template v-if="selected">
        <UiBadge :tone="badgeOf(selected).tone">{{ badgeOf(selected).label }}</UiBadge>

        <section class="detail">
          <h3 class="detail__title">Event</h3>
          <dl class="detail__rows">
            <div><dt>Date</dt><dd>{{ formatDate(selected.eventDate) }}{{ selected.eventTime ? `, ${selected.eventTime}` : '' }}</dd></div>
            <div><dt>Guests</dt><dd>{{ selected.numberOfGuests }}</dd></div>
            <div><dt>Location</dt><dd>{{ selected.location || 'To be confirmed' }}</dd></div>
          </dl>
        </section>

        <section class="detail">
          <h3 class="detail__title">Caterer and package</h3>
          <dl class="detail__rows">
            <div><dt>Caterer</dt><dd>{{ providerName(selected) }}</dd></div>
            <div><dt>Package</dt><dd>{{ packageName(selected) }}</dd></div>
          </dl>
        </section>

        <section v-if="hasQuote(selected)" class="detail detail--quote">
          <h3 class="detail__title">Quote</h3>
          <dl class="detail__rows">
            <div><dt>Quoted total</dt><dd class="detail__strong">{{ formatRM(selected.quotedAmount) }}</dd></div>
            <div v-if="quotedPerPax(selected)"><dt>Per guest</dt><dd>{{ formatRM(quotedPerPax(selected)) }}</dd></div>
            <div v-if="selected.quotationPdfUrl">
              <dt>Quotation PDF</dt>
              <dd><a :href="pdfUrl(selected)" target="_blank" rel="noopener noreferrer" class="quote__link">Open PDF</a></dd>
            </div>
          </dl>
        </section>

        <section class="detail">
          <h3 class="detail__title">Your requirements</h3>
          <p v-if="getCategorizedRequirements(selected).length === 0" class="detail__text">No special requirements submitted.</p>
          <div v-else class="req">
            <div
              v-for="(group, groupIndex) in getCategorizedRequirements(selected)"
              :key="`${selected._id}-group-${groupIndex}`"
              class="req__group"
            >
              <p class="req__name">{{ group.name }}</p>
              <p v-if="isSingleLineRequirementCategory(group.name)" class="detail__text">{{ getSingleLineRequirement(group) }}</p>
              <ol v-else-if="shouldUseNumberedRequirements(group.name)" class="req__list">
                <li v-for="(item, itemIndex) in group.items" :key="itemIndex">{{ item }}</li>
              </ol>
              <ul v-else class="req__list req__list--plain">
                <li v-for="(item, itemIndex) in group.items" :key="itemIndex">{{ item }}</li>
              </ul>
            </div>
          </div>
        </section>

        <section v-if="selected.adminNotes" class="detail">
          <h3 class="detail__title">Notes from the caterer</h3>
          <p class="detail__text">{{ selected.adminNotes }}</p>
        </section>
      </template>
      <template #footer>
        <UiButton variant="secondary" @click="selected = null">Close</UiButton>
        <template v-if="selected && isQuoted(selected)">
          <UiButton variant="danger" @click="confirmAction = { type: 'reject', quotation: selected }">Decline</UiButton>
          <UiButton v-if="!expiryOf(selected).expired" @click="confirmAction = { type: 'accept', quotation: selected }">Accept quote</UiButton>
        </template>
        <UiButton v-else-if="selected && selected.status === 'accepted' && !orderFor(selected) && !bookingCancelled(selected) && !dueOf(selected)?.overdue" @click="payNow(selected)">Pay now</UiButton>
      </template>
    </UiModal>

    <UiModal :open="Boolean(confirmAction)" :title="confirmCopy.title" @close="closeConfirm">
      <p class="detail__text">{{ confirmCopy.message }}</p>
      <p v-if="actionError" class="cf-alert cf-alert--error confirm__error" role="alert">{{ actionError }}</p>
      <template #footer>
        <UiButton variant="secondary" :disabled="acting" @click="closeConfirm">Not now</UiButton>
        <UiButton :variant="confirmAction && confirmAction.type === 'reject' ? 'danger' : 'primary'" :loading="acting" @click="runConfirmedAction">
          {{ confirmCopy.button }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { useQuotationsStore } from '@/stores/quotations'
import { useOrdersStore } from '@/stores/orders'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { assetUrl } from '@/services/api'
import { buildCheckoutData } from '@/utils/checkout.js'
import { formatDate, formatRM } from '@/utils/format.js'
import { quotationStatus, quotationTab } from '@/utils/statusLabels.js'
import { quoteExpiry } from '@/utils/quoteExpiry.js'
import { payDeadline } from '@/utils/orderActions.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { firstPage, showMoreLabel } from '@/utils/paging.js'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const EMPTY = {
  all: { title: 'No quotations yet', message: 'Pick a package from a caterer and request a quote. It only takes a minute.' },
  awaiting: { title: 'Nothing waiting', message: 'Requests the caterer hasn\'t answered yet will show up here.' },
  quoted: { title: 'No quotes to review', message: 'When a caterer sends you a price, you can accept or decline it here.' },
  accepted: { title: 'No accepted quotes', message: 'Quotes you accept show up here, ready to pay.' },
  rejected: { title: 'No closed quotes', message: 'Quotes you decline, and requests that expire before the caterer prices them, show up here.' }
}

export default {
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiModal, UiSkeleton },
  data() {
    return {
      pageSize: 10,
      shown: 10,
      activeTab: 'all',
      tabs: [
        { id: 'all', label: 'All' },
        { id: 'awaiting', label: 'Awaiting quote' },
        { id: 'quoted', label: 'Quoted' },
        { id: 'accepted', label: 'Accepted' },
        { id: 'rejected', label: 'Closed' }
      ],
      loading: true,
      loadError: false,
      selected: null,
      confirmAction: null,
      acting: false,
      actionError: ''
    }
  },
  watch: {
    pageKey() {
      this.shown = this.pageSize
    }
  },
  computed: {
    pagedItems() {
      return firstPage(this.visibleQuotations, this.shown)
    },
    moreLabel() {
      return showMoreLabel(this.visibleQuotations.length, this.shown, this.pageSize)
    },
    // A new tab or search starts again from the first page
    pageKey() {
      return this.activeTab
    },
    authStore() {
      return useAuthStore()
    },
    quotationsStore() {
      return useQuotationsStore()
    },
    ordersStore() {
      return useOrdersStore()
    },
    quotations() {
      return this.quotationsStore.quotations || []
    },
    counts() {
      const counts = { all: this.quotations.length, awaiting: 0, quoted: 0, accepted: 0, rejected: 0 }
      this.quotations.forEach(q => { counts[quotationTab(q.status)] += 1 })
      return counts
    },
    visibleQuotations() {
      if (this.activeTab === 'all') return this.quotations
      return this.quotations.filter(q => quotationTab(q.status) === this.activeTab)
    },
    emptyCopy() {
      return this.quotations.length ? EMPTY[this.activeTab] : EMPTY.all
    },
    confirmCopy() {
      const action = this.confirmAction
      if (!action) return { title: '', message: '', button: '' }
      const who = this.providerName(action.quotation)
      const amount = formatRM(action.quotation.quotedAmount)
      if (action.type === 'accept') {
        return {
          title: 'Accept this quote?',
          message: `You're accepting ${who}'s quote of ${amount}. Next you'll pay to confirm the booking.`,
          button: 'Accept and pay'
        }
      }
      return {
        title: 'Decline this quote?',
        message: `${who} will be told you declined their quote of ${amount}. This can't be undone.`,
        button: 'Decline quote'
      }
    }
  },
  async mounted() {
    await this.load()
  },
  methods: {
    formatDate,
    formatRM,
    quotationStatus,
    tabOf(quotation) {
      return quotationTab(quotation.status)
    },
    expiryOf(quotation) {
      return quoteExpiry(quotation)
    },
    // Accepted and not booked yet: when it has to be paid by
    dueOf(quotation) {
      return this.orderFor(quotation) || this.bookingCancelled(quotation) ? null : payDeadline(quotation)
    },
    // Matches the server: a quote whose booking was cancelled can't be paid again
    bookingCancelled(quotation) {
      const id = String(quotation._id)
      return (this.ordersStore.orders || []).some(order => String(order.quotationId) === id && order.status === 'cancelled')
    },
    badgeOf(quotation) {
      return this.expiryOf(quotation).expired ? { label: 'Expired', tone: 'gray' } : quotationStatus(quotation.status)
    },
    async load() {
      this.loading = true
      this.loadError = false
      await Promise.all([this.quotationsStore.fetchMyQuotations(), this.ordersStore.fetchMyOrders()])
      this.loadError = Boolean(this.quotationsStore.error)
      this.loading = false
      if (!this.loadError && this.counts.quoted && this.activeTab === 'all') {
        this.activeTab = 'quoted'
      }
    },
    isQuoted(quotation) {
      return quotation.status === 'quoted' || quotation.status === 'quotedEdited'
    },
    hasQuote(quotation) {
      return (this.isQuoted(quotation) || quotation.status === 'accepted') && Number(quotation.quotedAmount) > 0
    },
    providerName(quotation) {
      return quotation?.providerId?.businessName || quotation?.providerId?.username || 'Caterer'
    },
    packageName(quotation) {
      return quotation?.packageId?.name || quotation?.packageName || 'Custom quotation'
    },
    quotedPerPax(quotation) {
      const amount = Number(quotation?.quotedAmount || 0)
      const guests = Number(quotation?.numberOfGuests || 0)
      return amount && guests ? amount / guests : 0
    },
    pdfUrl(quotation) {
      return assetUrl(quotation?.quotationPdfUrl)
    },
    orderFor(quotation) {
      const id = String(quotation._id)
      return (this.ordersStore.orders || []).find(order => String(order.quotationId) === id && order.status !== 'cancelled')
    },
    closeConfirm() {
      if (this.acting) return
      this.confirmAction = null
      this.actionError = ''
    },
    async runConfirmedAction() {
      const { type, quotation } = this.confirmAction
      const id = quotation._id || quotation.id
      this.acting = true
      this.actionError = ''
      try {
        if (type === 'accept') {
          const accepted = await this.quotationsStore.acceptQuotation(id)
          this.acting = false
          this.confirmAction = null
          this.selected = null
          this.payNow(accepted || { ...quotation, status: 'accepted' })
        } else {
          await this.quotationsStore.rejectQuotation(id)
          this.acting = false
          this.confirmAction = null
          this.selected = null
          useToastStore().show('Quote declined.')
        }
      } catch (error) {
        this.acting = false
        this.actionError = error.response?.data?.message || 'Something went wrong. Please try again.'
      }
    },
    payNow(quotation) {
      // The accept response is not populated, so keep the provider/package objects from the list.
      const full = { ...quotation }
      const listed = this.quotations.find(q => q._id === quotation._id)
      if (listed) {
        if (typeof full.providerId !== 'object') full.providerId = listed.providerId
        if (typeof full.packageId !== 'object') full.packageId = listed.packageId
      }
      sessionStorage.setItem('checkoutData', JSON.stringify(buildCheckoutData(full, this.authStore.user)))
      this.$router.push('/payment')
    },
    // Groups the request summary text into categories for the details view.
    getCategorizedRequirements(quotation) {
      const rawText = String(quotation?.additionalRequests || '').trim()
      if (!rawText) return []

      const groups = {}
      const normalizedLines = rawText
        .split(/\r?\n|;/)
        .map(line => line.trim())
        .filter(Boolean)

      const isBoilerplateLine = (line) => {
        const cleaned = String(line || '').trim()
        if (!cleaned) return true
        if (/^[━\-_=]{3,}$/.test(cleaned)) return true

        const upper = cleaned.toUpperCase()
        const ignoredHeaders = [
          'QUOTATION REQUEST',
          'SELECTED ITEMS',
          'BASED ON PACKAGE',
          'STANDARD PRICE'
        ]
        return ignoredHeaders.some(header => upper.includes(header))
      }

      const addGroupItem = (name, item) => {
        const categoryName = this.normalizeRequirementCategory(name)
        if (!groups[categoryName]) {
          groups[categoryName] = []
        }
        if (item && item.trim()) {
          const cleanedItem = item.trim()

          if (this.isSingleLineRequirementCategory(categoryName)) {
            if (groups[categoryName].length === 0) {
              groups[categoryName].push(cleanedItem)
            } else {
              groups[categoryName][0] = `${groups[categoryName][0]} ${cleanedItem}`.replace(/\s+/g, ' ').trim()
            }
            return
          }

          groups[categoryName].push(cleanedItem)
        }
      }

      let currentCategory = 'General'

      normalizedLines.forEach((line) => {
        const upperLine = line.toUpperCase()
        if (upperLine.startsWith('CUSTOMER REMARKS')) {
          currentCategory = 'Customer remarks'
          if (!groups[currentCategory]) {
            groups[currentCategory] = []
          }
          return
        }

        if (isBoilerplateLine(line)) {
          return
        }

        const headingOnlyMatch = line.match(/^([^:]{2,40})\s*:\s*$/)
        if (headingOnlyMatch) {
          currentCategory = this.normalizeRequirementCategory(headingOnlyMatch[1])
          if (!groups[currentCategory]) {
            groups[currentCategory] = []
          }
          return
        }

        const categoryMatch = line.match(/^([^:]{2,40})\s*:\s*(.+)$/)

        if (categoryMatch) {
          const category = this.normalizeRequirementCategory(categoryMatch[1])
          const body = categoryMatch[2].trim()

          currentCategory = category

          const numberedItemMatches = body.match(/\d+[)\-]\s+[^\d].*?(?=(?:\s\d+[)\-]\s+)|$)|\d+\.(?!\d)\s+.*?(?=(?:\s\d+\.(?!\d)\s+)|$)/g)

          if (Array.isArray(numberedItemMatches) && numberedItemMatches.length > 0) {
            numberedItemMatches
              .map(item => item.replace(/^\d+\s*[)\.-]\s*/, '').trim())
              .filter(Boolean)
              .forEach(item => addGroupItem(category, item))
            return
          }

          body
            .split(/,/)
            .map(part => part.trim())
            .filter(Boolean)
            .forEach(item => addGroupItem(category, item))
          return
        }

        const cleanedItem = line
          .replace(/^[-•]\s*/, '')
          .replace(/^\d+\s*[\.)-]\s*/, '')
          .trim()

        if (cleanedItem) {
          addGroupItem(currentCategory, cleanedItem)
        }
      })

      return Object.entries(groups)
        .map(([name, items]) => ({ name, items }))
        .filter(group => group.items.length > 0)
    },
    normalizeRequirementCategory(categoryName) {
      const normalizedCategory = String(categoryName || '')
        .toLowerCase()
        .replace(/[^a-z\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim()

      const categoryMap = {
        rice: 'Rice',
        'main dish': 'Main dish',
        'main dishes': 'Main dish',
        'side dish': 'Side dish',
        sides: 'Side dish',
        drinks: 'Beverage',
        drink: 'Beverage',
        beverage: 'Beverage',
        beverages: 'Beverage',
        dessert: 'Dessert',
        desserts: 'Dessert',
        'waiter service': 'Waiter service',
        venue: 'Venue',
        'customer remarks': 'Customer remarks',
        note: 'Note',
        notes: 'Note',
        general: 'General'
      }

      if (!normalizedCategory) return 'General'
      return categoryMap[normalizedCategory] || this.toTitleCase(normalizedCategory)
    },
    toTitleCase(text) {
      return String(text || '')
        .split(' ')
        .filter(Boolean)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
    },
    shouldUseNumberedRequirements(categoryName) {
      const normalizedCategory = this.normalizeRequirementCategory(categoryName).toLowerCase()

      const numberedCategories = new Set([
        'rice',
        'main dish',
        'side dish',
        'beverage',
        'dessert'
      ])

      return numberedCategories.has(normalizedCategory)
    },
    isSingleLineRequirementCategory(categoryName) {
      const normalizedCategory = this.normalizeRequirementCategory(categoryName).toLowerCase()
      return normalizedCategory === 'waiter service' || normalizedCategory === 'venue'
    },
    getSingleLineRequirement(group) {
      if (!group || !Array.isArray(group.items) || group.items.length === 0) {
        return '-'
      }
      return group.items.join(' ').replace(/\s+/g, ' ').trim()
    }
  }
}
</script>

<style scoped>
.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}

.page-head__title {
  font-size: var(--cf-text-2xl);
}

.page-head__sub {
  margin-top: 4px;
  color: var(--cf-muted);
}

.tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 20px;
  overflow-x: auto;
  border-bottom: 1px solid var(--cf-border);
  scrollbar-width: none;
}

.tabs__tab {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--cf-text);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.tabs__tab:hover {
  color: var(--cf-ink);
}

.tabs__tab.is-active {
  border-bottom-color: var(--cf-green-600);
  color: var(--cf-green-700);
}

.tabs__tab:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.tabs__count {
  min-width: 22px;
  padding: 1px 7px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-surface);
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  text-align: center;
}

.tabs__tab.is-active .tabs__count {
  background: var(--cf-green-100);
  color: var(--cf-green-700);
}

.list {
  display: grid;
  gap: 16px;
  list-style: none;
}

.quote--action {
  border-color: #bfdbfe;
}

.quote__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.quote__number {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
}

.quote__caterer {
  margin-top: 10px;
  font-size: var(--cf-text-lg);
}

.quote__package {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.quote__facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
  padding: 12px 0;
  border-top: 1px solid var(--cf-border-soft);
  border-bottom: 1px solid var(--cf-border-soft);
}

.quote__facts dt {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.quote__facts dd {
  margin: 2px 0 0;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.quote__facts dd.quote__total {
  color: var(--cf-green-700);
  font-size: var(--cf-text-md);
  font-weight: 800;
}

.quote__hint {
  margin: -4px 0 14px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.quote__hint--expired {
  color: var(--cf-danger);
}

.quote__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.quote__paid {
  margin-left: auto;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.quote__paid--off {
  color: var(--cf-muted);
  font-weight: 500;
}

.quote__link {
  color: var(--cf-green-700);
  font-weight: 600;
}

.detail {
  margin-top: 18px;
}

.detail--quote {
  padding: 14px;
  border-radius: var(--cf-radius);
  background: var(--cf-green-50);
}

.detail__title {
  margin-bottom: 8px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.detail__rows {
  display: grid;
  gap: 6px;
}

.detail__rows > div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: var(--cf-text-sm);
}

.detail__rows dt {
  color: var(--cf-muted);
}

.detail__rows dd {
  margin: 0;
  color: var(--cf-ink);
  font-weight: 600;
  text-align: right;
  overflow-wrap: anywhere;
}

.detail__strong {
  color: var(--cf-green-700) !important;
  font-size: var(--cf-text-md);
  font-weight: 800 !important;
}

.detail__text {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.req {
  display: grid;
  gap: 12px;
}

.req__name {
  color: var(--cf-ink);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.req__list {
  margin-top: 4px;
  padding-left: 20px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.req__list--plain {
  list-style: disc;
}

.confirm__error {
  margin-top: 12px;
}

@media (max-width: 479px) {
  .quote__facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .quote__paid {
    margin-left: 0;
  }
}
</style>
