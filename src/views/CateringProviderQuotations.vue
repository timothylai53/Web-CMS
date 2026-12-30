<template>
  <div class="pp-page">
    <template v-if="!isQuoteEditor">
      <header class="pp-head">
        <div>
          <h1 class="pp-title">Quotations</h1>
          <p class="pp-sub">Price new requests, follow up on quotes you sent and see which ones customers accepted.</p>
        </div>
      </header>

      <UiTabs v-model="tab" :tabs="tabs" label="Quotation status" />

      <div class="pp-toolbar">
        <label class="pp-search">
          <span class="cf-sr-only">Search quotations</span>
          <UiIcon name="search" :size="16" />
          <input v-model.trim="search" type="search" placeholder="Search requests" />
        </label>
        <span class="pp-muted">{{ filteredQuotations.length }} {{ filteredQuotations.length === 1 ? 'request' : 'requests' }}</span>
      </div>

      <UiEmptyState
        v-if="loadError && !loaded"
        icon="alert"
        tone="error"
        title="We couldn't load your quotations"
        :message="loadError"
      >
        <UiButton :loading="quotationsStore.loading" @click="reload">Retry</UiButton>
      </UiEmptyState>

      <div v-else-if="!loaded" class="pp-table-card quotes__loading">
        <UiSkeleton v-for="n in 4" :key="n" height="56px" />
      </div>

      <UiEmptyState
        v-else-if="!filteredQuotations.length"
        icon="file-text"
        :title="search ? 'No requests match your search' : emptyText.title"
        :message="search ? 'Try a customer name, a package or a request number.' : emptyText.message"
      />

      <div v-else v-fit-table class="pp-table-card">
        <table class="pp-table">
          <thead>
            <tr>
              <th scope="col">Request</th>
              <th scope="col">Customer</th>
              <th scope="col">Event</th>
              <th scope="col" class="pp-num">Quote</th>
              <th scope="col">Status</th>
              <th scope="col"><span class="cf-sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="quotation in pagedItems" :key="quotation._id">
              <td data-label="Request">
                <div>
                  <p class="pp-strong pp-nowrap">
                    {{ requestNo(quotation) }}
                    <UiBadge v-if="isNewQuotation(quotation.createdAt, quotation.status)" tone="green">New</UiBadge>
                  </p>
                  <p class="pp-muted quotes__package">{{ getPackageName(quotation) }}</p>
                  <p class="pp-muted pp-nowrap">Sent {{ formatDate(quotation.createdAt) }}</p>
                </div>
              </td>
              <td data-label="Customer">
                <div>
                  <p class="pp-strong">{{ quotation.customerName || 'Customer' }}</p>
                  <p class="pp-muted pp-nowrap">{{ getCustomerPhone(quotation) }}</p>
                </div>
              </td>
              <td data-label="Event">
                <div>
                  <p>{{ formatDate(quotation.eventDate) }}</p>
                  <p class="pp-muted">{{ quotation.numberOfGuests || '—' }} guests · {{ quotation.eventType || 'Event' }}</p>
                  <p class="pp-muted quotes__loc">{{ getEventLocation(quotation) }}</p>
                </div>
              </td>
              <td data-label="Quote" class="pp-num">
                <span v-if="hasQuote(quotation)" class="pp-strong">{{ formatRM(quotation.quotedAmount) }}</span>
                <span v-else class="pp-muted">Not quoted yet</span>
              </td>
              <td data-label="Status">
                <UiBadge :tone="providerQuotationStatus(quotation.status).tone">{{ providerQuotationStatus(quotation.status).label }}</UiBadge>
                <p v-if="quoteExpiry(quotation).text" :class="['quotes__expiry', { 'quotes__expiry--expired': quoteExpiry(quotation).expired }]">
                  {{ quoteExpiry(quotation).text }}
                </p>
              </td>
              <td data-label="">
                <div class="pp-row-actions">
                  <UiButton v-if="needsQuote(quotation)" size="sm" @click="openQuoteModal(quotation)">Price this request</UiButton>
                  <UiButton v-else-if="canEditQuotedQuotation(quotation)" size="sm" variant="secondary" @click="openQuoteModal(quotation)">Edit quote</UiButton>
                  <UiButton size="sm" variant="ghost" @click="viewQuotation(quotation)">Details</UiButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="moreLabel" class="cf-more">
        <UiButton variant="secondary" @click="shown += pageSize">{{ moreLabel }}</UiButton>
      </div>
    </template>

    <template v-else>
      <nav class="quotes__crumbs" aria-label="Breadcrumb">
        <button type="button" class="quotes__back" @click="closeQuoteModal">Quotations</button>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{{ requestNo(selectedQuotation) }}</span>
      </nav>
      <header class="pp-head">
        <div>
          <h1 class="pp-title">{{ isEditingQuoted ? 'Update your quote' : 'Price this request' }}</h1>
          <p class="pp-sub">For {{ selectedQuotation.customerName || 'the customer' }} · {{ getPackageName(selectedQuotation) }}</p>
        </div>
      </header>

      <div class="pp-grid-main">
        <UiCard>
          <form id="quoteForm" class="qe" novalidate @submit.prevent="sendQuotation">
            <div class="qe__reference">
              <div>
                <p class="pp-muted">Package list price</p>
                <p class="pp-strong">{{ getPackagePriceReference(selectedQuotation) }}</p>
              </div>
              <div>
                <p class="pp-muted">Per guest</p>
                <p class="pp-strong">{{ formatRM(getPerPaxReference(selectedQuotation)) }}</p>
              </div>
              <div>
                <p class="pp-muted">Guests</p>
                <p class="pp-strong">{{ selectedQuotation.numberOfGuests || '—' }}</p>
              </div>
            </div>

            <div class="cf-field">
              <label class="cf-field__label" for="qe-price">Total price for the customer</label>
              <div class="qe__money">
                <span class="qe__prefix" aria-hidden="true">RM</span>
                <input
                  id="qe-price"
                  v-model.number="quoteForm.price"
                  type="number"
                  min="0"
                  step="0.01"
                  class="cf-field__control qe__money-input"
                  :aria-invalid="formError && formErrorField === 'price' ? 'true' : undefined"
                  @input="markPriceAsManual"
                  @blur="normalizeManualPrice"
                />
              </div>
              <p class="qe__auto">
                Suggested: <strong>{{ formatRM(autoCalculatedTotal) }}</strong> (package + extra items)
                <button type="button" class="qe__link" @click="applyAutoCalculatedTotal(true)">Use suggested price</button>
              </p>
            </div>

            <UiTextarea
              v-model="quoteForm.message"
              label="Message to the customer"
              :rows="5"
              :hint="`${(quoteForm.message || '').trim().length} characters · at least 20. The customer sees this with your PDF.`"
            />

            <fieldset class="qe__items">
              <legend class="cf-field__label">Extra items or quantity changes</legend>
              <p class="pp-muted">Shown to the customer and added to the suggested price.</p>
              <div class="qe__items-head" aria-hidden="true">
                <span>Item</span><span>Category</span><span>Qty</span><span>Total (RM)</span><span></span>
              </div>
              <div v-for="(item, index) in quoteForm.additionalItems" :key="`additional-item-${index}`" class="qe__item">
                <label class="qe__cell">
                  <span class="qe__cell-label">Item</span>
                  <input
                    v-if="item.__customName"
                    v-model="item.name"
                    type="text"
                    class="cf-field__control"
                    placeholder="Item name"
                    @blur="handleCustomItemNameBlur(item)"
                  />
                  <select v-else class="cf-field__control" :value="item.name" @change="handleAdditionalItemNameChange(item, $event.target.value)">
                    <option value="">Choose an item…</option>
                    <option v-for="option in additionalItemNameOptions" :key="option" :value="option">{{ option }}</option>
                    <option value="__other__">Other…</option>
                  </select>
                </label>
                <label class="qe__cell">
                  <span class="qe__cell-label">Category</span>
                  <input
                    v-if="item.__customCategory"
                    v-model="item.category"
                    type="text"
                    class="cf-field__control"
                    placeholder="Category"
                    @blur="handleCustomItemCategoryBlur(item)"
                  />
                  <select v-else class="cf-field__control" :value="item.category" @change="handleAdditionalItemCategoryChange(item, $event.target.value)">
                    <option value="">Category…</option>
                    <option v-for="option in additionalItemCategoryOptions" :key="option" :value="option">{{ option }}</option>
                    <option value="__other__">Other…</option>
                  </select>
                </label>
                <label class="qe__cell">
                  <span class="qe__cell-label">Qty</span>
                  <input v-model.number="item.quantity" type="number" min="1" class="cf-field__control" />
                </label>
                <label class="qe__cell">
                  <span class="qe__cell-label">Total (RM)</span>
                  <input v-model.number="item.total" type="number" min="0" step="0.01" class="cf-field__control" />
                </label>
                <button type="button" class="qe__remove" :aria-label="`Remove item ${index + 1}`" @click="removeAdditionalItem(index)">
                  <UiIcon name="trash" :size="16" />
                </button>
              </div>
              <div class="qe__items-foot">
                <UiButton size="sm" variant="secondary" @click="addAdditionalItem"><UiIcon name="plus" :size="14" /> Add item</UiButton>
                <span class="pp-muted">Extras total: <strong>{{ formatRM(additionalItemsTotal) }}</strong></span>
              </div>
            </fieldset>

            <UiInput v-model.number="quoteForm.validUntilDays" type="number" min="1" label="Quote valid for (days)" :hint="`Valid until ${quoteValidUntilDate}`" />

          </form>
        </UiCard>

        <div class="qe__side">
          <UiCard>
            <h2 class="pp-section-title">Quote summary</h2>
            <dl class="pp-details">
              <div><dt>Package (list price)</dt><dd>{{ getPackagePriceReference(selectedQuotation) }}</dd></div>
              <div><dt>Package after discounts</dt><dd>{{ formatRM(packagePricingBreakdown.discountedPackageSubtotal) }}</dd></div>
              <div><dt>Waiter service</dt><dd>{{ formatRM(packagePricingBreakdown.waiterServiceSubtotal) }}</dd></div>
              <div><dt>Venue service</dt><dd>{{ formatRM(packagePricingBreakdown.venueServiceSubtotal) }}</dd></div>
              <div><dt>Package subtotal</dt><dd>{{ formatRM(packageBaseSubtotal) }}</dd></div>
              <div><dt>Extra items</dt><dd>{{ formatRM(additionalItemsTotal) }}</dd></div>
              <div class="qe__total"><dt>Your quote</dt><dd>{{ formatRM(quoteForm.price || 0) }}</dd></div>
              <div><dt>Per guest</dt><dd>{{ formatRM(quotedPerPax) }}</dd></div>
            </dl>
            <p v-if="formError" class="cf-alert cf-alert--error qe__error" role="alert">{{ formError }}</p>
            <div class="qe__actions">
              <UiButton type="submit" form="quoteForm" size="lg" block :loading="sending">
                {{ isEditingQuoted ? 'Send updated quote' : 'Send quote' }}
              </UiButton>
              <UiButton variant="secondary" block :loading="previewing" :disabled="sending" @click="previewQuotationPdf">
                <UiIcon name="file-text" :size="16" /> Preview PDF
              </UiButton>
            </div>
            <p class="pp-muted qe__note">We'll make the PDF, attach it to the quote and let the customer know.</p>
          </UiCard>

          <UiCard>
            <h2 class="pp-section-title">The request</h2>
            <dl class="pp-details">
              <div><dt>Customer</dt><dd>{{ selectedQuotation.customerName || '—' }}</dd></div>
              <div><dt>Email</dt><dd>{{ getCustomerEmail(selectedQuotation) }}</dd></div>
              <div><dt>Phone</dt><dd>{{ getCustomerPhone(selectedQuotation) }}</dd></div>
              <div><dt>Event date</dt><dd>{{ formatDate(selectedQuotation.eventDate) }}</dd></div>
              <div><dt>Time</dt><dd>{{ selectedQuotation.eventTime || 'Not given' }}</dd></div>
              <div><dt>Guests</dt><dd>{{ selectedQuotation.numberOfGuests || '—' }}</dd></div>
              <div><dt>Location</dt><dd>{{ getEventLocation(selectedQuotation) }}</dd></div>
              <div><dt>Dishes chosen</dt><dd>{{ getSelectedItemsCount(selectedQuotation) }}</dd></div>
            </dl>
            <h3 class="qe__sub">Requirements</h3>
            <RequirementGroups :groups="requirementBlocks(selectedQuotation)" />
          </UiCard>
        </div>
      </div>
    </template>

    <UiModal :open="showDetailsModal && Boolean(selectedQuotation)" :title="selectedQuotation ? `Request ${requestNo(selectedQuotation)}` : ''" width="720px" @close="closeDetailsModal">
      <template v-if="selectedQuotation">
        <div class="quotes__status">
          <UiBadge :tone="providerQuotationStatus(selectedQuotation.status).tone">{{ providerQuotationStatus(selectedQuotation.status).label }}</UiBadge>
          <span class="pp-muted">Sent {{ formatDate(selectedQuotation.createdAt) }}</span>
          <span v-if="quoteExpiry(selectedQuotation).text" :class="['quotes__expiry', { 'quotes__expiry--expired': quoteExpiry(selectedQuotation).expired }]">
            · {{ quoteExpiry(selectedQuotation).text }}<template v-if="quoteExpiry(selectedQuotation).expired">. Edit and send it again to give the customer another week.</template>
          </span>
        </div>
        <div class="quotes__grid">
          <section class="quotes__box">
            <h3 class="quotes__heading">Customer and event</h3>
            <dl class="pp-details">
              <div><dt>Name</dt><dd>{{ selectedQuotation.customerName || '—' }}</dd></div>
              <div><dt>Phone</dt><dd>{{ getCustomerPhone(selectedQuotation) }}</dd></div>
              <div><dt>Email</dt><dd>{{ getCustomerEmail(selectedQuotation) }}</dd></div>
              <div><dt>Date</dt><dd>{{ formatDate(selectedQuotation.eventDate) }}</dd></div>
              <div><dt>Time</dt><dd>{{ selectedQuotation.eventTime || 'Not given' }}</dd></div>
              <div><dt>Guests</dt><dd>{{ selectedQuotation.numberOfGuests || '—' }}</dd></div>
              <div><dt>Type</dt><dd>{{ selectedQuotation.eventType || 'Event' }}</dd></div>
              <div><dt>Location</dt><dd>{{ getEventLocation(selectedQuotation) }}</dd></div>
              <div><dt>Package</dt><dd>{{ getPackageName(selectedQuotation) }}</dd></div>
            </dl>
            <UiButton v-if="customerChatLink(selectedQuotation)" size="sm" variant="secondary" class="quotes__chat" :to="customerChatLink(selectedQuotation)">
              <UiIcon name="chat" :size="14" /> Message customer
            </UiButton>
          </section>
          <section class="quotes__box">
            <h3 class="quotes__heading">Your quote</h3>
            <template v-if="hasQuote(selectedQuotation)">
              <p class="quotes__amount">{{ formatRM(selectedQuotation.quotedAmount) }}</p>
              <p class="pp-muted">{{ formatRM(getQuotedPerPax(selectedQuotation)) }} per guest · updated {{ formatDate(selectedQuotation.updatedAt) }}</p>
              <p class="quotes__message">{{ selectedQuotation.adminNotes || 'No message.' }}</p>
              <a v-if="selectedQuotation.quotationPdfUrl" :href="resolveUploadUrl(selectedQuotation.quotationPdfUrl)" target="_blank" rel="noopener" class="quotes__pdf">
                <UiIcon name="download" :size="16" /> Open quote PDF
              </a>
            </template>
            <p v-else class="pp-muted">You haven't priced this request yet.</p>
          </section>
        </div>
        <section class="quotes__box quotes__reqs">
          <h3 class="quotes__heading">Requirements</h3>
          <RequirementGroups :groups="requirementBlocks(selectedQuotation)" />
        </section>
      </template>
      <template #footer>
        <UiButton variant="secondary" @click="closeDetailsModal">Close</UiButton>
        <UiButton v-if="selectedQuotation && needsQuote(selectedQuotation)" @click="startQuoteFromDetails">Price this request</UiButton>
        <UiButton v-else-if="selectedQuotation && canEditQuotedQuotation(selectedQuotation)" @click="startQuoteFromDetails">Edit quote</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { useQuotationsStore } from '@/stores/quotations'
import { useAuthStore } from '@/stores/auth'
import { quotationAPI } from '@/services/api'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { useToastStore } from '@/stores/toast'
import { useProviderWorkStore } from '@/stores/providerWork'
import { customerChatLink, matchesQuotationTab, providerQuotationStatus, quoteMessageForEditing } from '@/utils/providerWork.js'
import { quoteExpiry } from '@/utils/quoteExpiry.js'
import { formatDate, formatRM } from '@/utils/format.js'
import RequirementGroups from '@/components/portal/RequirementGroups.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { firstPage, showMoreLabel } from '@/utils/paging.js'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const TABS = [
  { value: 'new', label: 'Needs a quote' },
  { value: 'sent', label: 'Quote sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'declined', label: 'Declined or expired' },
  { value: 'all', label: 'All' }
]

const EMPTY = {
  new: { title: 'No requests waiting', message: 'New quote requests from customers appear here.' },
  sent: { title: 'No quotes waiting on customers', message: 'Quotes you send stay here until the customer answers.' },
  accepted: { title: 'No accepted quotes yet', message: 'Quotes customers accept move here and become orders.' },
  declined: { title: 'No declined quotes', message: 'Quotes customers turn down, and requests that expired unpriced, are kept here.' },
  all: { title: 'No quote requests yet', message: 'Customers request quotes from your shop page. They appear here.' }
}

export default {
  name: 'CateringProviderQuotations',
  components: { RequirementGroups, UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiModal, UiSkeleton, UiTabs, UiTextarea },
  setup() {
    return { toast: useToastStore(), work: useProviderWorkStore() }
  },
  data() {
    return {
      pageSize: 25,
      shown: 25,
      search: '',
      loaded: false,
      sending: false,
      previewing: false,
      formError: '',
      formErrorField: '',
      isQuoteEditor: false,
      showDetailsModal: false,
      selectedQuotation: null,
      baseQuoteAmount: 0,
      isPriceManuallyEdited: false,
      additionalItemNameOptions: [
        'Extra Waiter',
        'Additional Main Dish',
        'Additional Side Dish',
        'Additional Beverage',
        'Additional Dessert',
        'VIP Table Setup',
        'Canopy Rental',
        'Transport Fee',
        'Overtime Service',
        'Equipment Rental'
      ],
      additionalItemCategoryOptions: [
        'Service',
        'Main Dish',
        'Side Dish',
        'Beverage',
        'Dessert',
        'Equipment',
        'Logistics',
        'Venue',
        'Other'
      ],
      quoteForm: {
        price: null,
        message: '',
        additionalItems: [
          {
            name: '',
            category: '',
            quantity: 1,
            total: 0
          }
        ],
        notes: '',
        validUntilDays: 7
      }
    }
  },
  computed: {
    pagedItems() {
      return firstPage(this.filteredQuotations, this.shown)
    },
    moreLabel() {
      return showMoreLabel(this.filteredQuotations.length, this.shown, this.pageSize)
    },
    // A new tab or search starts again from the first page
    pageKey() {
      return `${this.tab}|${this.search}`
    },
    quotationsStore() {
      return useQuotationsStore()
    },
    authStore() {
      return useAuthStore()
    },
    allQuotations() {
      return this.quotationsStore.allQuotations
    },
    loadError() {
      return this.quotationsStore.error
    },
    tab: {
      get() {
        const requested = this.$route.query.tab
        return TABS.some(tab => tab.value === requested) ? requested : this.defaultTab
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, tab: value } })
      }
    },
    defaultTab() {
      if (this.allQuotations.some(q => matchesQuotationTab(q, 'new'))) return 'new'
      if (this.allQuotations.some(q => matchesQuotationTab(q, 'sent'))) return 'sent'
      return 'all'
    },
    tabs() {
      return TABS.map(tab => ({ ...tab, count: this.allQuotations.filter(q => matchesQuotationTab(q, tab.value)).length }))
    },
    filteredQuotations() {
      const term = this.search.toLowerCase()
      return this.allQuotations
        .filter(q => matchesQuotationTab(q, this.tab))
        .filter(q => !term || [this.requestNo(q), q._id, q.customerName, this.getCustomerPhone(q), this.getPackageName(q)]
          .some(value => String(value || '').toLowerCase().includes(term)))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    },
    emptyText() {
      return EMPTY[this.tab]
    },
    isEditingQuoted() {
      return this.isQuotedLikeStatus(this.selectedQuotation?.status)
    },
    quotedPerPax() {
      const guests = Number(this.selectedQuotation?.numberOfGuests || 0)
      if (!guests) return 0
      return this.toMoney(Number(this.quoteForm.price || 0) / guests)
    },
    packagePricingBreakdown() {
      return this.getPackagePricingBreakdown(this.selectedQuotation, this.baseQuoteAmount)
    },
    packageBaseSubtotal() {
      // 1. If we have a valid breakdown (with your new Lump Sum math), use it first!
      if (this.packagePricingBreakdown.hasPackagePricing) {
        return this.packagePricingBreakdown.packageSubtotal
      }

      // 2. Otherwise, fall back to the baseQuoteAmount
      return this.toMoney(Math.max(0, Number(this.baseQuoteAmount) || 0))
    },
    autoCalculatedTotal() {
      return this.toMoney(this.packageBaseSubtotal + this.additionalItemsTotal)
    },
    quoteValidUntilDate() {
      const days = Math.max(1, Number(this.quoteForm.validUntilDays) || 1)
      const date = new Date()
      date.setDate(date.getDate() + days)
      return date.toLocaleDateString('en-MY', { month: 'short', day: 'numeric', year: 'numeric' })
    },
    additionalItemsTotal() {
      if (!Array.isArray(this.quoteForm.additionalItems)) return 0
      const cents = this.quoteForm.additionalItems.reduce((sum, item) => {
        return sum + this.toCents(item?.total)
      }, 0)
      return this.fromCents(cents)
    }
  },
  watch: {
    pageKey() {
      this.shown = this.pageSize
    },
    additionalItemsTotal() {
      this.applyAutoCalculatedTotal()
    }
  },
  methods: {
    customerChatLink,
    // 在 methods 里面添加这个函数
isNewQuotation(createdAt, status) {
  if (status !== 'pending') return false; // 只有 pending 才算新提醒
  const quoteDate = new Date(createdAt);
  const now = new Date();
  const diffHours = (now - quoteDate) / (1000 * 60 * 60);
  return diffHours <= 24; // 24小时内的订单标记为 NEW
},
    toCents(value) {
      const numberValue = Number(value)
      if (!Number.isFinite(numberValue)) return 0
      return Math.round((numberValue + Number.EPSILON) * 100)
    },
    fromCents(cents) {
      const centsValue = Number(cents)
      if (!Number.isFinite(centsValue)) return 0
      return centsValue / 100
    },
    toMoney(value) {
      const num = Number(value);
      if (isNaN(num)) return 0;
      // Use Math.round to avoid floating point errors before returning a clean float
      return Math.round((num + Number.EPSILON) * 100) / 100;
    },
    getPackagePricingBreakdown(quotation, fallbackSubtotal = 0) {
      const packageData = quotation?.packageId || {}
      const guestsCount = Math.max(0, Number(quotation?.numberOfGuests) || 0)

      // 1. Detect if this is a Lump Sum package (flexible check)
      const packageName = String(packageData.name || '').toLowerCase();
      const isLumpSum = packageName.includes('lump sum') ||
        packageName.includes('wedding premium') ||
        packageName.includes('premium') ||
        packageName.includes('wedding') ||
        packageName.includes('Lump Sum') ||// <-- ADD YOUR PACKAGE NAME HERE
        packageData.isLumpSumPackage === true;

      const basePriceValue = Math.max(0, Number(packageData?.price) || 0)

      // 2. Logic for Original Price: Don't multiply if it's a lump sum
      const originalPackageSubtotalRaw = isLumpSum
        ? basePriceValue
        : (guestsCount > 0 ? basePriceValue * guestsCount : 0);

      const discountedPerPax = Math.max(0, Number(packageData?.discountedPrice) || 0)
      const discountMinPax = Number(packageData?.discountMinPax)
      const hasDiscountThreshold = Number.isFinite(discountMinPax) && discountMinPax > 0

      // 3. Logic for Discounted/Incremental Price
      let discountedPackageSubtotalRaw = originalPackageSubtotalRaw;

      if (isLumpSum) {
        // Applying your custom incremental rule: RM 13,888 + (extra guests * discountedPrice)
        if (guestsCount > discountMinPax && discountMinPax > 0) {
          const extraGuests = guestsCount - discountMinPax;
          discountedPackageSubtotalRaw = basePriceValue + (extraGuests * discountedPerPax);
        }
     } else {
        // Standard Per Pax discount logic (Tiered / Excess Pax)
        const isDiscountEligible = Boolean(packageData?.discountEnabled)
          && discountedPerPax > 0
          && guestsCount > 0
          && (!hasDiscountThreshold || guestsCount >= discountMinPax)

        if (isDiscountEligible) {
          // ✅ 阶梯打折逻辑：
          // 没达到门槛的人数（按原价 basePriceValue 算）
          const normalPaxCount = Math.max(0, discountMinPax - 1);
          // 超出门槛的人数（按折扣价 discountedPerPax 算）
          const discountedPaxCount = Math.max(0, guestsCount - normalPaxCount);
          
          discountedPackageSubtotalRaw = (normalPaxCount * basePriceValue) + (discountedPaxCount * discountedPerPax);
        }
      }

      const waiterFee = Math.max(0, Number(packageData?.waiterFee) || 0)
      const waiterQuantity = Math.max(0, Number(packageData?.waiterQuantity) || 0)
      const waiterQuantityUsed = waiterQuantity > 0 ? waiterQuantity : 1
      const waiterServiceSubtotalRaw = Boolean(packageData?.waitersAvailable) && waiterFee > 0
        ? waiterFee * waiterQuantityUsed
        : 0

      const venueFee = Math.max(0, Number(packageData?.venueFee) || 0)
      const venueServiceSubtotalRaw = Boolean(packageData?.venueAvailable) && venueFee > 0
        ? venueFee
        : 0

      const packageSubtotalRaw = discountedPackageSubtotalRaw + waiterServiceSubtotalRaw + venueServiceSubtotalRaw
      const originalWithServicesSubtotalRaw = originalPackageSubtotalRaw + waiterServiceSubtotalRaw + venueServiceSubtotalRaw
      const fallback = this.toMoney(Math.max(0, Number(fallbackSubtotal) || 0))

      const hasPackagePricing = originalPackageSubtotalRaw > 0 || waiterServiceSubtotalRaw > 0 || venueServiceSubtotalRaw > 0

      return {
        hasPackagePricing,
        guestsCount,
        waiterQuantityUsed,
        originalPackageSubtotal: hasPackagePricing ? this.toMoney(originalPackageSubtotalRaw) : fallback,
        discountedPackageSubtotal: hasPackagePricing ? this.toMoney(discountedPackageSubtotalRaw) : fallback,
        waiterServiceSubtotal: this.toMoney(waiterServiceSubtotalRaw),
        venueServiceSubtotal: this.toMoney(venueServiceSubtotalRaw),
        originalWithServicesSubtotal: hasPackagePricing ? this.toMoney(originalWithServicesSubtotalRaw) : fallback,
        packageSubtotal: hasPackagePricing ? this.toMoney(packageSubtotalRaw) : fallback,
        discountSavings: hasPackagePricing
          ? this.toMoney(Math.max(0, originalPackageSubtotalRaw - discountedPackageSubtotalRaw))
          : 0
      }
    },
    handleAdditionalItemNameChange(item, selectedValue) {
      if (!item) return
      if (selectedValue === '__other__') {
        item.__customName = true
        item.name = ''
        return
      }
      item.__customName = false
      item.name = String(selectedValue || '').trim()
    },
    handleCustomItemNameBlur(item) {
      if (!item) return
      const value = String(item.name || '').trim()
      if (!value) {
        item.__customName = false
      }
      item.name = value
    },
    handleAdditionalItemCategoryChange(item, selectedValue) {
      if (!item) return
      if (selectedValue === '__other__') {
        item.__customCategory = true
        item.category = ''
        return
      }
      item.__customCategory = false
      item.category = String(selectedValue || '').trim()
    },
    handleCustomItemCategoryBlur(item) {
      if (!item) return
      const value = String(item.category || '').trim()
      if (!value) {
        item.__customCategory = false
      }
      item.category = value
    },
    markPriceAsManual() {
      this.isPriceManuallyEdited = true
    },
    normalizeManualPrice() {
      if (this.quoteForm.price === null || this.quoteForm.price === undefined || this.quoteForm.price === '') {
        return
      }
      this.quoteForm.price = this.toMoney(this.quoteForm.price)
    },
    applyAutoCalculatedTotal(force = false) {
      if (this.isPriceManuallyEdited && !force) {
        return
      }
      this.quoteForm.price = this.autoCalculatedTotal
    },
    createEmptyAdditionalItem() {
      return {
        name: '',
        category: '',
        quantity: 1,
        total: 0
      }
    },
    addAdditionalItem() {
      this.quoteForm.additionalItems.push(this.createEmptyAdditionalItem())
    },
    removeAdditionalItem(index) {
      this.quoteForm.additionalItems.splice(index, 1)
      if (!this.quoteForm.additionalItems.length) {
        this.quoteForm.additionalItems.push(this.createEmptyAdditionalItem())
      }
    },
    getNormalizedAdditionalItems() {
      const rows = Array.isArray(this.quoteForm.additionalItems) ? this.quoteForm.additionalItems : []
      return rows
        .map(row => ({
          name: String(row?.name || '').trim(),
          category: String(row?.category || '').trim(),
          quantity: Math.max(1, Number(row?.quantity) || 1),
          total: this.toMoney(Math.max(0, Number(row?.total) || 0))
        }))
        .filter(row => row.name)
    },
    getAdditionalItemsTextForMessage() {
      const items = this.getNormalizedAdditionalItems()
      if (!items.length) return ''
      return items
        .map((item, idx) => `${idx + 1}. ${item.name} | Category: ${item.category || '-'} | Qty: ${item.quantity} | Total: RM ${item.total.toFixed(2)}`)
        .join('\n')
    },
    getAdditionalItemsTextForPdf() {
      const items = this.getNormalizedAdditionalItems()
      if (!items.length) return 'No additional adjustments.'
      const lines = items.map((item, idx) => `${idx + 1}. ${item.name} (Category: ${item.category || '-'})  Qty: ${item.quantity}  Total: RM ${item.total.toFixed(2)}`)
      lines.push(`Total Additional Items: RM ${this.toMoney(items.reduce((sum, item) => sum + item.total, 0)).toFixed(2)}`)
      return lines.join('\n')
    },
    formatDate,
    formatRM,
    providerQuotationStatus,
    quoteExpiry,
    requestNo(quotation) {
      if (!quotation) return ''
      return quotation.quotationId || `#${String(quotation._id || '').slice(-6).toUpperCase()}`
    },
    hasQuote(quotation) {
      return Number(quotation?.quotedAmount) > 0
    },
    // 'Reviewed' is an old in-between status that still has no price, so it gets priced like a new request.
    needsQuote(quotation) {
      return quotation?.status === 'pending' || quotation?.status === 'reviewed'
    },
    requirementBlocks(quotation) {
      return this.getCategorizedRequirements(quotation).map(group => {
        if (this.isSingleLineRequirementCategory(group.name)) {
          return { name: group.name, mode: 'line', text: this.getSingleLineRequirement(group), items: [] }
        }
        return { name: group.name, mode: this.shouldUseNumberedRequirements(group.name) ? 'numbered' : 'list', items: group.items }
      })
    },
    async reload() {
      await this.quotationsStore.loadFromStorage()
      if (!this.quotationsStore.error) this.loaded = true
    },
    startQuoteFromDetails() {
      const quotation = this.selectedQuotation
      this.closeDetailsModal()
      this.openQuoteModal(quotation)
    },
    showFormError(message, field = '') {
      this.formError = message
      this.formErrorField = field
    },
    isQuotedLikeStatus(status) {
      return status === 'quoted' || status === 'quotedEdited'
    },
    canEditQuotedQuotation(quotation) {
      return this.isQuotedLikeStatus(quotation?.status)
    },
    formatQuotationStatus(status) {
      if (status === 'quotedEdited') return 'Quoted Edited'
      if (!status) return '-'
      return status
    },
    truncateText(text, length) {
      if (!text) return ''
      return text.length > length ? text.substring(0, length) + '...' : text
    },
    getCustomerEmail(quotation) {
      return quotation?.contactEmail || quotation?.email || quotation?.userId?.email || 'No Email'
    },
    getCustomerPhone(quotation) {
      return quotation?.contactPhone || quotation?.phoneNumber || 'No Phone'
    },
    getEventLocation(quotation) {
      return quotation?.eventLocation || quotation?.location || 'Not specified'
    },
    getPackageName(quotation) {
      return quotation?.packageName || quotation?.packageId?.name || 'Custom Package'
    },
    getSpecialRequirements(quotation) {
      return quotation?.specialRequirements || quotation?.additionalRequests || ''
    },
    getCategorizedRequirements(quotation) {
      const rawText = String(quotation?.additionalRequests || quotation?.specialRequirements || '').trim()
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
    },
    getSelectedItemsCount(quotation) {
      const foods = Array.isArray(quotation?.selectedFoods) ? quotation.selectedFoods.length : 0
      const drinks = Array.isArray(quotation?.selectedDrinks) ? quotation.selectedDrinks.length : 0
      const cakes = Array.isArray(quotation?.selectedCakes) ? quotation.selectedCakes.length : 0
      return foods + drinks + cakes
    },
    getPackagePriceReference(quotation) {
      const pkg = quotation?.packageId || {};
      const packagePrice = Number(pkg.price || 0);
      const guests = Number(quotation?.numberOfGuests || 0);

      // Correctly define packageName using pkg
      const packageName = String(pkg.name || '').toLowerCase();

      const isLumpSum = packageName.includes('lump sum') ||
        packageName.includes('wedding premium') ||
        packageName.includes('premium') ||
        packageName.includes('wedding') ||
        pkg.isLumpSumPackage === true;

      if (isLumpSum) {
        return `RM ${packagePrice.toFixed(2)}`; // Just the base price
      }
      return `RM ${(packagePrice * guests).toFixed(2)}`; // Price * Guests for normal
    },

    getPerPaxReference(quotation) {
      const pkg = quotation?.packageId || {};
      const packagePrice = Number(pkg.price || 0);
      const guests = Number(quotation?.numberOfGuests || 0);

      // Correctly define packageName using pkg
      const packageName = String(pkg.name || '').toLowerCase();

      const isLumpSum = packageName.includes('lump sum') ||
        packageName.includes('wedding premium') ||
        packageName.includes('premium') ||
        packageName.includes('wedding') ||
        pkg.isLumpSumPackage === true;

      if (isLumpSum && guests > 0) {
        return packagePrice / guests; // Show what the fixed price averages out to per person
      }
      return packagePrice;
    },
    getQuotedPerPax(quotation) {
      const quoted = Number(quotation?.quotedAmount || 0)
      const guests = Number(quotation?.numberOfGuests || 0)
      if (!quoted || !guests) return 0
      return quoted / guests
    },
    openQuoteModal(quotation) {
      this.selectedQuotation = quotation;
      this.isQuoteEditor = true;
      this.formError = '';
      this.formErrorField = '';
      window.scrollTo({ top: 0 });

      // STEP 1: Reset the manual edit flag immediately to prevent old logic from blocking
      this.isPriceManuallyEdited = false;

      const pkg = quotation?.packageId || {};
      const basePrice = Number(pkg.price || 0);
      const guests = Number(quotation.numberOfGuests || 0);

      // Correctly define packageName using pkg
      const packageName = String(pkg.name || '').toLowerCase();

      const isLumpSum = packageName.includes('lump sum') ||
        packageName.includes('wedding premium') ||
        packageName.includes('premium') ||
        packageName.includes('wedding') ||
        pkg.isLumpSumPackage === true;

      // STEP 2: Explicitly calculate the reference without multiplication for Lump Sum
      const initialRefPrice = isLumpSum ? basePrice : (basePrice * guests);

      // STEP 3: Pass 0 as fallback to ensure breakdown uses its internal math only
      const packageBreakdown = this.getPackagePricingBreakdown(quotation, 0);

      // STEP 4: Force the baseQuoteAmount to the correct subtotal
      const freshSubtotal = packageBreakdown.packageSubtotal;
      this.baseQuoteAmount = Number(quotation?.quotedAmount || 0) > 0
        ? Number(quotation.quotedAmount)
        : freshSubtotal;

      // STEP 5: Set the form price to the NEW baseQuoteAmount
      this.quoteForm.price = this.baseQuoteAmount;

      // ... rest of your form initialization ...
      this.quoteForm.validUntilDays = 7;
      this.quoteForm.additionalItems = [this.createEmptyAdditionalItem()];

      // Set the default message
      this.quoteForm.message = this.isQuotedLikeStatus(quotation?.status)
        ? (quoteMessageForEditing(quotation?.adminNotes) || `Dear ${quotation.customerName},\n\nPlease find our revised quotation for your review.`)
        : `Dear ${quotation.customerName},\n\nThank you for your inquiry. We are pleased to offer our ${this.getPackageName(quotation)} package for your event.\n\nThis quote includes menu preparation, event service coordination, and cleanup support.\n\nPlease review and confirm before the validity date.`;

      this.quoteForm.notes = '';
    },
    closeQuoteModal() {
      this.isQuoteEditor = false
      this.formError = ''
      this.formErrorField = ''
      this.selectedQuotation = null
      this.baseQuoteAmount = 0
      this.isPriceManuallyEdited = false
      this.quoteForm = {
        price: null,
        message: '',
        additionalItems: [this.createEmptyAdditionalItem()],
        notes: '',
        validUntilDays: 7
      }
    },
    resolveUploadUrl(filePath) {
      if (!filePath) return ''
      if (filePath.startsWith('http') || filePath.startsWith('data:')) {
        return filePath
      }
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
      const hostBase = apiUrl.replace(/\/api\/?$/, '')
      let normalizedPath = filePath.startsWith('/') ? filePath : `/${filePath}`
      if (normalizedPath.startsWith('/uploads/')) {
        normalizedPath = `/api${normalizedPath}`
      }
      return `${hostBase}${normalizedPath}`
    },
    getCustomerRequirementsText(quotation) {
      const groups = this.getCategorizedRequirements(quotation)
      if (!groups.length) {
        return 'No special requirements submitted.'
      }
      return groups
        .map(group => {
          const items = Array.isArray(group.items) ? group.items : []
          if (!items.length) return `${group.name}: -`
          return `${group.name}:\n${items.map(item => `• ${item}`).join('\n')}`
        })
        .join('\n\n')
    },
    buildQuotationPdfFileName(quotation) {
      const quoteId = quotation?.quotationId || (quotation?._id || 'quote').slice(-6)
      const customer = String(quotation?.customerName || 'customer').replace(/[^a-zA-Z0-9]+/g, '-')
      return `quotation-${quoteId}-${customer}.pdf`
    },
    async uploadQuotationPdfFile(pdfBlob, fileName) {
      const formData = new FormData()
      const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' })
      formData.append('pdf', pdfFile)
      const response = await quotationAPI.uploadQuotationPdf(formData)
      return {
        quotationPdfUrl: response?.data?.pdfPath || null,
        quotationPdfName: response?.data?.fileName || fileName
      }
    },
    async generateQuotationPdf(quotation, validUntilText) {
      const doc = new jsPDF({ unit: 'mm', format: 'a4' })
      const pageWidth = doc.internal.pageSize.getWidth()
      const pageHeight = doc.internal.pageSize.getHeight()
      const margin = 14
      const contentWidth = pageWidth - (margin * 2)
      let y = 0

      const provider = this.authStore?.user || {}
      const providerName = provider.businessName || provider.fullName || 'Catering Provider'
      const providerPhone = provider.phone || '-'
      const providerEmail = provider.email || '-'
      const providerAddress = provider.address || '-'
      const quoteCode = (quotation?.quotationNumber || quotation?._id || '-').toString().slice(-8).toUpperCase()
      const todayText = new Date().toLocaleDateString('en-MY', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
      const guestsCount = Math.max(0, Number(quotation?.numberOfGuests) || 0)
      const quotedTotal = Math.max(0, Number(this.quoteForm.price) || 0)
      const additionalItems = this.getNormalizedAdditionalItems()
      const additionalTotal = additionalItems.reduce((sum, item) => sum + item.total, 0)
      const basePackageTotal = Math.max(0, quotedTotal - additionalTotal)
      const packageBreakdown = this.getPackagePricingBreakdown(quotation, basePackageTotal)
      const basePerPax = guestsCount > 0 ? (packageBreakdown.discountedPackageSubtotal / guestsCount) : packageBreakdown.discountedPackageSubtotal

      const formatCurrency = (value) => `RM ${Number(value || 0).toFixed(2)}`

      const drawHeader = (firstPage = false) => {
        doc.setFillColor(30, 58, 138)
        doc.rect(0, 0, pageWidth, 28, 'F')

        doc.setTextColor(255, 255, 255)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(14)
        doc.text(providerName, margin, 11)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        const contactLine = `${providerPhone}  |  ${providerEmail}`
        const providerAddressLine = String(providerAddress || '-').replace(/\r?\n/g, ', ')
        doc.text(doc.splitTextToSize(contactLine, contentWidth * 0.52), margin, 17)
        doc.text(doc.splitTextToSize(providerAddressLine, contentWidth * 0.52), margin, 22)

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(19)
        doc.text('QUOTATION', pageWidth - margin, 12, { align: 'right' })

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        const subtitle = firstPage ? `Ref: ${quoteCode}` : `Quote Ref: ${quoteCode}`
        doc.text(subtitle, pageWidth - margin, 18, { align: 'right' })

        doc.setTextColor(0, 0, 0)
        return 34
      }

      const drawSectionTitle = (title, topY) => {
        doc.setFillColor(241, 245, 249)
        doc.rect(margin, topY, contentWidth, 7, 'F')
        doc.setDrawColor(203, 213, 225)
        doc.rect(margin, topY, contentWidth, 7)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)
        doc.text(title, margin + 3, topY + 4.8)
      }

      const ensureSpace = (requiredHeight) => {
        if (y + requiredHeight > pageHeight - 16) {
          doc.addPage()
          y = drawHeader(false)
        }
      }

      const renderParagraphBlock = (title, text, minHeight = 24) => {
        const blockText = String(text || '-').trim() || '-'
        ensureSpace(minHeight + 12)
        drawSectionTitle(title, y)
        y += 9

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9.5)
        const wrapped = doc.splitTextToSize(blockText, contentWidth - 6)
        const textHeight = Math.max(minHeight, wrapped.length * 4.8)

        doc.setDrawColor(203, 213, 225)
        doc.rect(margin, y - 2, contentWidth, textHeight + 4)
        doc.text(wrapped, margin + 3, y + 2)
        y += textHeight + 6
      }

      y = drawHeader(true)

      autoTable(doc, {
        startY: y,
        theme: 'grid',
        margin: { left: margin, right: margin },
        head: [['Quotation Info', 'Details']],
        body: [
          ['Quotation Ref', quoteCode],
          ['Issue Date', todayText],
          ['Valid Until', validUntilText],
          ['Event Date', this.formatDate(quotation?.eventDate)],
          ['Guests', guestsCount > 0 ? `${guestsCount} Pax` : '-'],
          ['Package', this.getPackageName(quotation)]
        ],
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold', fontSize: 9.5 },
        bodyStyles: { fontSize: 9, cellPadding: 2.6 },
        columnStyles: {
          0: { cellWidth: 45, fontStyle: 'bold' },
          1: { cellWidth: contentWidth - 45 }
        }
      })
      y = (doc.lastAutoTable?.finalY || y) + 6

      const providerBlock = [
        providerName,
        `Phone: ${providerPhone}`,
        `Email: ${providerEmail}`,
        `Address: ${String(providerAddress || '-').replace(/\r?\n/g, ', ')}`
      ].join('\n')

      const customerBlock = [
        `${quotation?.customerName || '-'}`,
        `Email: ${this.getCustomerEmail(quotation)}`,
        `Phone: ${this.getCustomerPhone(quotation)}`,
        `Location: ${this.getEventLocation(quotation)}`,
        `Event Time: ${quotation?.eventTime || 'Not specified'}`
      ].join('\n')

      autoTable(doc, {
        startY: y,
        theme: 'grid',
        margin: { left: margin, right: margin },
        head: [['Provider Details', 'Customer & Event Details']],
        body: [[providerBlock, customerBlock]],
        headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: 'bold', fontSize: 9.5 },
        bodyStyles: { fontSize: 9, cellPadding: 3, valign: 'top', lineColor: [203, 213, 225] },
        columnStyles: {
          0: { cellWidth: contentWidth / 2 },
          1: { cellWidth: contentWidth / 2 }
        }
      })
      y = (doc.lastAutoTable?.finalY || y) + 6

      const requirementsGroups = this.getCategorizedRequirements(quotation)
      const requirementsRows = requirementsGroups.length
        ? requirementsGroups.map((group) => {
          const items = Array.isArray(group?.items) ? group.items : []
          const details = items.length
            ? items.map((item, index) => `${index + 1}. ${item}`).join('\n')
            : '-'
          return [group.name, details]
        })
        : [['General', 'No special requirements submitted.']]

      autoTable(doc, {
        startY: y,
        theme: 'grid',
        margin: { left: margin, right: margin },
        head: [['Customer Requirements', 'Details']],
        body: requirementsRows,
        headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: 'bold', fontSize: 9.5 },
        bodyStyles: { fontSize: 8.8, cellPadding: 2.4, valign: 'top' },
        columnStyles: {
          0: { cellWidth: 48, fontStyle: 'bold' },
          1: { cellWidth: contentWidth - 48 }
        }
      })
      y = (doc.lastAutoTable?.finalY || y) + 6

      const itemRows = [
        [
          `Catering Package - ${this.getPackageName(quotation)}`,
          formatCurrency(basePerPax),
          guestsCount > 0 ? String(guestsCount) : '-',
          formatCurrency(packageBreakdown.discountedPackageSubtotal)
        ]
      ]

      if (packageBreakdown.waiterServiceSubtotal > 0) {
        itemRows.push([
          'Waiter Service',
          formatCurrency(packageBreakdown.waiterServiceSubtotal / packageBreakdown.waiterQuantityUsed),
          String(packageBreakdown.waiterQuantityUsed),
          formatCurrency(packageBreakdown.waiterServiceSubtotal)
        ])
      }

      if (packageBreakdown.venueServiceSubtotal > 0) {
        itemRows.push([
          'Venue Service',
          formatCurrency(packageBreakdown.venueServiceSubtotal),
          '1',
          formatCurrency(packageBreakdown.venueServiceSubtotal)
        ])
      }

      additionalItems.forEach((item) => {
        const qty = Math.max(1, Number(item.quantity) || 1)
        const unitPrice = item.total / qty
        itemRows.push([
          item.name,
          formatCurrency(unitPrice),
          String(qty),
          formatCurrency(item.total)
        ])
      })

      autoTable(doc, {
        startY: y,
        theme: 'grid',
        margin: { left: margin, right: margin },
        head: [['Description', 'Unit Price', 'Qty', 'Amount']],
        body: itemRows,
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold', fontSize: 9.5 },
        bodyStyles: { fontSize: 8.9, cellPadding: 2.4, valign: 'top' },
        columnStyles: {
          0: { cellWidth: contentWidth * 0.52 },
          1: { cellWidth: contentWidth * 0.16, halign: 'right' },
          2: { cellWidth: contentWidth * 0.12, halign: 'center' },
          3: { cellWidth: contentWidth * 0.20, halign: 'right', fontStyle: 'bold' }
        }
      })
      y = (doc.lastAutoTable?.finalY || y) + 6

      autoTable(doc, {
        startY: y,
        theme: 'grid',
        margin: { left: margin + (contentWidth * 0.42), right: margin },
        body: [
          ['Original Package Price', formatCurrency(packageBreakdown.originalPackageSubtotal)],
          ['Discounted Package Price', formatCurrency(packageBreakdown.discountedPackageSubtotal)],
          ['Waiter Service', formatCurrency(packageBreakdown.waiterServiceSubtotal)],
          ['Venue Service', formatCurrency(packageBreakdown.venueServiceSubtotal)],
          ['Package Subtotal (After Discount)', formatCurrency(packageBreakdown.packageSubtotal)],
          ['Additional Items', formatCurrency(additionalTotal)],
          ['Total Quoted Amount', formatCurrency(quotedTotal)],
          ['Valid Until', validUntilText]
        ],
        bodyStyles: { fontSize: 9.1, cellPadding: 2.4 },
        columnStyles: {
          0: { cellWidth: contentWidth * 0.34, fontStyle: 'bold' },
          1: { cellWidth: contentWidth * 0.24, halign: 'right' }
        },
        didParseCell: (data) => {
          if (data.row.index === 6) {
            data.cell.styles.fontStyle = 'bold'
            data.cell.styles.fillColor = [239, 246, 255]
          }
        }
      })
      y = (doc.lastAutoTable?.finalY || y) + 6

      renderParagraphBlock('Message to Customer', this.quoteForm.message, 24)

      if (this.quoteForm.notes) {
        renderParagraphBlock('Internal Notes', this.quoteForm.notes, 16)
      }

      ensureSpace(22)
      drawSectionTitle('Terms & Notes', y)
      y += 9
      doc.setDrawColor(203, 213, 225)
      doc.rect(margin, y - 2, contentWidth, 18)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      const terms = [
        '1. This quotation remains valid until the stated validity date.',
        '2. Final booking is confirmed upon customer acceptance and payment terms.',
        '3. Additional changes requested after acceptance may affect final pricing.'
      ]
      doc.text(terms, margin + 3, y + 2.5)

      const footerY = pageHeight - 10
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8.5)
      doc.setTextColor(71, 85, 105)
      doc.text('Generated by Catering Management System', margin, footerY)
      doc.text(`Page 1 of ${doc.getNumberOfPages()}`, pageWidth - margin, footerY, { align: 'right' })
      doc.setTextColor(0, 0, 0)

      const totalPages = doc.getNumberOfPages()
      for (let page = 1; page <= totalPages; page++) {
        doc.setPage(page)
        const pageFooterY = pageHeight - 10
        doc.setFont('helvetica', 'italic')
        doc.setFontSize(8.5)
        doc.setTextColor(71, 85, 105)
        doc.text('Generated by Catering Management System', margin, pageFooterY)
        doc.text(`Page ${page} of ${totalPages}`, pageWidth - margin, pageFooterY, { align: 'right' })
      }
      doc.setTextColor(0, 0, 0)

      return doc.output('blob')
    },
    async sendQuotation() {
      if (this.sending) return
      const normalizedPrice = this.toMoney(this.quoteForm.price)
      if (!normalizedPrice || normalizedPrice <= 0) {
        this.showFormError('Enter a total price above RM 0.', 'price')
        return
      }
      if (!this.quoteForm.message || this.quoteForm.message.trim().length < 20) {
        this.showFormError('Write the customer a short message, at least 20 characters.', 'message')
        return
      }
      this.showFormError('')
      this.sending = true

      const validityDays = Math.max(1, Number(this.quoteForm.validUntilDays) || 1)
      const validUntil = new Date()
      validUntil.setDate(validUntil.getDate() + validityDays)
      const validUntilText = validUntil.toLocaleDateString('en-MY', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })

      const additionalItemsText = this.getAdditionalItemsTextForMessage()
      const adjustmentsText = additionalItemsText
        ? `\n\n[Additional Items / Quantity Changes]\n${additionalItemsText}`
        : ''

      const finalMessage = `${this.quoteForm.message}${adjustmentsText}\n\nQuote Valid Until: ${validUntilText}`

      try {
        const pdfBlob = await this.generateQuotationPdf(this.selectedQuotation, validUntilText)
        const generatedPdfName = this.buildQuotationPdfFileName(this.selectedQuotation)
        const uploadedPdf = await this.uploadQuotationPdfFile(pdfBlob, generatedPdfName)

        const nextStatus = this.isEditingQuoted ? 'quotedEdited' : 'quoted'

        await this.quotationsStore.updateQuotationStatus(
          this.selectedQuotation._id || this.selectedQuotation.id,
          nextStatus,
          finalMessage,
          normalizedPrice
        )

        await this.quotationsStore.updateQuotation(
          this.selectedQuotation._id || this.selectedQuotation.id,
          {
            quotationPdfUrl: uploadedPdf.quotationPdfUrl,
            quotationPdfName: uploadedPdf.quotationPdfName
          }
        )
        const customer = this.selectedQuotation.customerName || 'the customer'
        this.toast.show(`Quote sent to ${customer}.`, 'success')
        this.closeQuoteModal()
        this.work.refresh()
      } catch (error) {
        console.error(error)
        this.showFormError(error.response?.data?.message || "We couldn't send the quote. Check your connection and try again.")
      } finally {
        this.sending = false
      }
    },
    async previewQuotationPdf() {
      if (!this.selectedQuotation || this.previewing) return
      this.previewing = true

      const validityDays = Math.max(1, Number(this.quoteForm.validUntilDays) || 1)
      const validUntil = new Date()
      validUntil.setDate(validUntil.getDate() + validityDays)
      const validUntilText = validUntil.toLocaleDateString('en-MY', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })

      try {
        const pdfBlob = await this.generateQuotationPdf(this.selectedQuotation, validUntilText)
        const previewUrl = URL.createObjectURL(pdfBlob)
        window.open(previewUrl, '_blank', 'noopener,noreferrer')
        setTimeout(() => URL.revokeObjectURL(previewUrl), 30000)
      } catch (error) {
        console.error(error)
        this.toast.show("We couldn't make the preview PDF. Try again.", 'error')
      } finally {
        this.previewing = false
      }
    },
    viewQuotation(quotation) {
      this.selectedQuotation = quotation
      this.showDetailsModal = true
    },
    closeDetailsModal() {
      this.showDetailsModal = false
      this.selectedQuotation = null
    }
  },
  async mounted() {
    await this.reload()
    if (this.loaded && !this.$route.query.tab) this.$router.replace({ query: { ...this.$route.query, tab: this.defaultTab } })
  }
}
</script>

<style scoped>
.quotes__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.quotes__package,
.quotes__loc {
  max-width: 220px;
}

.quotes__crumbs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.quotes__back {
  padding: 0;
  border: 0;
  background: none;
  color: var(--cf-green-700);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.quotes__back:hover {
  text-decoration: underline;
}

.quotes__back:focus-visible,
.qe__link:focus-visible,
.qe__remove:focus-visible,
.quotes__pdf:focus-visible {
  outline: none;
  border-radius: var(--cf-radius-sm);
  box-shadow: var(--cf-focus);
}

.quotes__status {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}

.quotes__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;
}

.quotes__chat {
  margin-top: 12px;
}

.quotes__box {
  padding: 16px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius);
}

.quotes__reqs {
  margin-top: 16px;
}

.quotes__heading {
  margin-bottom: 12px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.quotes__amount {
  color: var(--cf-ink);
  font-size: var(--cf-text-2xl);
  font-weight: 800;
}

.quotes__message {
  margin-top: 12px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.quotes__pdf {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.quotes__pdf:hover {
  text-decoration: underline;
}

/* Quote editor */
.qe {
  display: grid;
  gap: 20px;
}

.qe__reference {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  font-size: var(--cf-text-sm);
}

.qe__money {
  position: relative;
}

.qe__prefix {
  position: absolute;
  top: 50%;
  left: 14px;
  color: var(--cf-muted);
  font-weight: 600;
  transform: translateY(-50%);
  pointer-events: none;
}

.qe__money-input {
  padding-left: 48px;
  font-size: var(--cf-text-lg);
  font-weight: 700;
}

.qe__auto {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin-top: 8px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.qe__auto strong {
  color: var(--cf-ink);
}

.qe__link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--cf-green-700);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.qe__link:hover {
  text-decoration: underline;
}

.qe__items {
  display: grid;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.qe__items > .pp-muted {
  margin-top: -6px;
  font-size: var(--cf-text-sm);
}

.qe__items-head,
.qe__item {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) 72px 110px 40px;
  gap: 8px;
  align-items: center;
}

.qe__items-head {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.qe__cell {
  min-width: 0;
}

.qe__cell-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.qe__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-muted);
  cursor: pointer;
}

.qe__remove:hover {
  border-color: var(--cf-danger);
  color: var(--cf-danger);
}

.qe__items-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: var(--cf-text-sm);
}

.qe__side {
  display: grid;
  gap: 20px;
  align-content: start;
}

.qe__total {
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--cf-border);
  font-size: var(--cf-text-md) !important;
}

.qe__total dt,
.qe__total dd {
  color: var(--cf-ink);
  font-weight: 800;
}

.qe__actions {
  display: grid;
  gap: 10px;
  margin-top: 20px;
}

.qe__error {
  margin-top: 16px;
}

.qe__note {
  margin-top: 10px;
  font-size: var(--cf-text-xs);
}

.qe__sub {
  margin: 18px 0 10px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

@media (min-width: 1024px) {
  .qe__side {
    position: sticky;
    top: 24px;
  }
}

@media (max-width: 640px) {
  .qe__reference {
    grid-template-columns: 1fr 1fr;
  }

  .qe__items-head {
    display: none;
  }

  .qe__item {
    grid-template-columns: 1fr 1fr;
    padding: 12px;
    border: 1px solid var(--cf-border-soft);
    border-radius: var(--cf-radius-sm);
  }

  .qe__cell-label {
    position: static;
    display: block;
    width: auto;
    height: auto;
    overflow: visible;
    clip: auto;
    margin-bottom: 4px;
    color: var(--cf-muted);
    font-size: var(--cf-text-xs);
    font-weight: 600;
  }

  .qe__remove {
    grid-column: 1 / -1;
    width: 100%;
  }
}
.quotes__expiry {
  margin: 4px 0 0;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.quotes__expiry--expired {
  color: var(--cf-danger);
  font-weight: 600;
}
</style>
