<template>
  <div class="cf-container cf-page">
    <header class="page-head">
      <div>
        <h1 class="page-head__title">My orders</h1>
        <p class="page-head__sub">Track your bookings and review caterers after your event.</p>
      </div>
      <UiButton variant="secondary" to="/caterers">Browse caterers</UiButton>
    </header>

    <div class="tabs" role="tablist" aria-label="Order status">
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

    <div v-if="loading && !orders.length" class="list">
      <UiCard v-for="n in 3" :key="n">
        <UiSkeleton height="14px" width="30%" />
        <UiSkeleton height="20px" width="60%" style="margin-top:12px" />
        <UiSkeleton height="14px" width="80%" style="margin-top:12px" />
      </UiCard>
    </div>

    <UiEmptyState
      v-else-if="loadError && !orders.length"
      icon="x"
      tone="error"
      title="We couldn't load your orders"
      message="Check your connection and try again."
    >
      <UiButton @click="load">Retry</UiButton>
    </UiEmptyState>

    <UiEmptyState
      v-else-if="!visibleOrders.length"
      icon="receipt"
      :title="emptyCopy.title"
      :message="emptyCopy.message"
    >
      <UiButton v-if="!orders.length" to="/caterers">Find a caterer</UiButton>
    </UiEmptyState>

    <ul v-else class="list">
      <li v-for="order in pagedItems" :key="order._id">
        <UiCard class="order">
          <div class="order__top">
            <span class="order__number">{{ orderNumber(order) }}</span>
            <div class="order__badges">
              <UiBadge :tone="orderStatus(order.status).tone">{{ orderStatus(order.status).label }}</UiBadge>
              <UiBadge v-if="showPaymentBadge(order)" :tone="paymentStatus(order.paymentStatus).tone">
                {{ paymentStatus(order.paymentStatus).label }}
              </UiBadge>
            </div>
          </div>

          <h2 class="order__caterer">{{ catererName(order) }}</h2>
          <p class="order__package">{{ order.packageName || 'Catering order' }}</p>

          <dl class="order__facts">
            <div>
              <dt>Event date</dt>
              <dd>{{ formatDate(order.eventDate) }}</dd>
            </div>
            <div>
              <dt>Guests</dt>
              <dd>{{ order.numberOfPax }}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd class="order__total">{{ formatRM(order.totalAmount) }}</dd>
            </div>
          </dl>

          <TransferSlipUpload
            v-if="canSendSlip(order)"
            :order="order"
            :caterer-name="catererName(order)"
            class="order__slip"
            @uploaded="ordersStore.replaceOrder($event)"
          />

          <p v-if="order.status === 'cancelled' && order.cancellationReason" class="order__note">
            {{ cancelledByText(order) }}: “{{ order.cancellationReason }}”
          </p>
          <p v-else-if="order.cancellationRequest" class="order__note">
            You asked {{ catererName(order) }} to cancel this order. They'll accept or reply soon.
          </p>

          <div class="order__actions">
            <UiButton variant="secondary" size="sm" @click="selectedOrder = order">View details</UiButton>
            <UiButton v-if="cancelOption(order) === 'cancel'" variant="ghost" size="sm" @click="openCancel(order)">
              Cancel order
            </UiButton>
            <UiButton v-else-if="cancelOption(order) === 'request'" variant="ghost" size="sm" @click="openCancel(order)">
              Request cancellation
            </UiButton>
            <UiButton v-if="hasReceipt(order)" variant="ghost" size="sm" :loading="downloading === order._id" @click="getReceipt(order)">
              <UiIcon name="download" :size="16" /> Receipt
            </UiButton>
            <template v-if="order.status === 'completed'">
              <span v-if="reviewedRating(order)" class="order__reviewed">
                Reviewed <span class="order__stars" :aria-label="`${reviewedRating(order)} out of 5 stars`">★{{ reviewedRating(order) }}</span>
              </span>
              <UiButton v-else-if="reviewsLoaded" size="sm" @click="reviewTarget = order">Write a review</UiButton>
            </template>
          </div>
        </UiCard>
      </li>
    </ul>
    <div v-if="moreLabel" class="cf-more">
      <UiButton variant="secondary" @click="shown += pageSize">{{ moreLabel }}</UiButton>
    </div>

    <UiModal :open="Boolean(selectedOrder)" :title="selectedOrder ? `Order ${orderNumber(selectedOrder)}` : ''" width="600px" @close="selectedOrder = null">
      <template v-if="selectedOrder">
        <div class="detail__badges">
          <UiBadge :tone="orderStatus(selectedOrder.status).tone">{{ orderStatus(selectedOrder.status).label }}</UiBadge>
          <UiBadge :tone="paymentStatus(selectedOrder.paymentStatus).tone">{{ paymentStatus(selectedOrder.paymentStatus).label }}</UiBadge>
        </div>

        <section class="detail">
          <h3 class="detail__title">Package</h3>
          <dl class="detail__rows">
            <div><dt>Caterer</dt><dd>{{ catererName(selectedOrder) }}</dd></div>
            <div><dt>Package</dt><dd>{{ selectedOrder.packageName || 'Catering order' }}</dd></div>
            <div><dt>Guests</dt><dd>{{ selectedOrder.numberOfPax }}</dd></div>
            <div v-if="selectedOrder.packagePrice"><dt>Price per guest</dt><dd>{{ formatRM(selectedOrder.packagePrice) }}</dd></div>
          </dl>
        </section>

        <section v-if="menuItems(selectedOrder).length" class="detail">
          <h3 class="detail__title">Menu</h3>
          <ul class="detail__tags">
            <li v-for="(item, index) in menuItems(selectedOrder)" :key="index">{{ item }}</li>
          </ul>
        </section>

        <section class="detail">
          <h3 class="detail__title">Event</h3>
          <dl class="detail__rows">
            <div><dt>Date</dt><dd>{{ formatDate(selectedOrder.eventDate) }}</dd></div>
            <div v-if="selectedOrder.eventTime"><dt>Time</dt><dd>{{ selectedOrder.eventTime }}</dd></div>
            <div><dt>Location</dt><dd>{{ selectedOrder.location || 'To be confirmed' }}</dd></div>
          </dl>
        </section>

        <section v-if="selectedOrder.status === 'cancelled'" class="detail">
          <h3 class="detail__title">Cancellation</h3>
          <p class="detail__text">
            {{ cancelledByText(selectedOrder) }}<template v-if="selectedOrder.cancelledAt"> on {{ formatDate(selectedOrder.cancelledAt) }}</template>.
            <template v-if="selectedOrder.cancellationReason"> Reason: “{{ selectedOrder.cancellationReason }}”</template>
          </p>
          <p v-if="selectedOrder.paymentStatus === 'refund_pending'" class="detail__text">
            {{ catererName(selectedOrder) }} owes you a refund of {{ formatRM(selectedOrder.totalAmount) }}. You'll be told when it's sent.
          </p>
          <p v-else-if="selectedOrder.paymentStatus === 'refunded'" class="detail__text">
            Your {{ formatRM(selectedOrder.totalAmount) }} was refunded<template v-if="selectedOrder.refundedAt"> on {{ formatDate(selectedOrder.refundedAt) }}</template>.
          </p>
        </section>

        <section v-if="selectedOrder.specialRequests" class="detail">
          <h3 class="detail__title">Special requests</h3>
          <p class="detail__text">{{ selectedOrder.specialRequests }}</p>
        </section>

        <dl class="detail__rows detail__charges">
          <div v-for="[label, value] in receiptRows(selectedOrder).charges" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
        </dl>
        <div class="detail__total">
          <span>Total</span>
          <span>{{ formatRM(selectedOrder.totalAmount) }}</span>
        </div>
      </template>
      <template #footer>
        <UiButton variant="secondary" @click="selectedOrder = null">Close</UiButton>
        <UiButton v-if="selectedOrder && hasReceipt(selectedOrder)" :loading="downloading === selectedOrder._id" @click="getReceipt(selectedOrder)">
          <UiIcon name="download" :size="16" /> Download receipt
        </UiButton>
      </template>
    </UiModal>

    <UiModal :open="Boolean(cancelTarget)" :title="cancelMode === 'request' ? 'Ask to cancel this order?' : 'Cancel this order?'" @close="cancelTarget = null">
      <template v-if="cancelTarget">
        <p v-if="cancelMode === 'request'" class="detail__text">
          {{ catererName(cancelTarget) }} has already confirmed {{ orderNumber(cancelTarget) }} for {{ formatDate(cancelTarget.eventDate) }},
          so they decide. Tell them why; if they cancel it, any payment is refunded.
        </p>
        <p v-else class="detail__text">
          {{ orderNumber(cancelTarget) }} with {{ catererName(cancelTarget) }} on {{ formatDate(cancelTarget.eventDate) }} will be cancelled.
          This can't be undone.
        </p>
        <UiTextarea
          v-model="cancelReason"
          :label="cancelMode === 'request' ? 'Why do you want to cancel?' : 'Reason (optional)'"
          rows="3"
          maxlength="500"
          :error="cancelError"
          class="detail__reason"
        />
      </template>
      <template #footer>
        <UiButton variant="secondary" :disabled="cancelling" @click="cancelTarget = null">Keep order</UiButton>
        <UiButton variant="danger" :loading="cancelling" @click="confirmCancel">
          {{ cancelMode === 'request' ? 'Send request' : 'Cancel order' }}
        </UiButton>
      </template>
    </UiModal>

    <UiModal :open="Boolean(reviewTarget)" title="Review your caterer" @close="reviewTarget = null">
      <ReviewForm v-if="reviewTarget" :order="reviewTarget" @submitted="onReviewed" @cancel="reviewTarget = null" />
    </UiModal>
  </div>
</template>

<script>
import { useOrdersStore } from '@/stores/orders'
import { useToastStore } from '@/stores/toast'
import { reviewAPI } from '@/services/api'
import { formatDate, formatRM } from '@/utils/format.js'
import { orderStatus, paymentStatus, orderTab } from '@/utils/statusLabels.js'
import { hasReceipt, receiptRows, downloadReceipt } from '@/utils/receipt.js'
import UiIcon from '@/components/ui/UiIcon.vue'
import ReviewForm from '@/components/storefront/ReviewForm.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { firstPage, showMoreLabel } from '@/utils/paging.js'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'
import { canSendSlip, customerCancelOption } from '@/utils/orderActions.js'
import TransferSlipUpload from '@/components/TransferSlipUpload.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const EMPTY = {
  active: { title: 'No active orders', message: 'Orders appear here after you pay for an accepted quote.' },
  completed: { title: 'No completed orders yet', message: 'After your event, come back here to review your caterer.' },
  cancelled: { title: 'No cancelled orders', message: "Orders you cancel will show up here." }
}

export default {
  components: { ReviewForm, TransferSlipUpload, UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiModal, UiSkeleton, UiTextarea },
  data() {
    return {
      pageSize: 10,
      shown: 10,
      activeTab: 'active',
      tabs: [
        { id: 'active', label: 'Active' },
        { id: 'completed', label: 'Completed' },
        { id: 'cancelled', label: 'Cancelled' }
      ],
      loading: true,
      loadError: false,
      selectedOrder: null,
      cancelTarget: null,
      cancelReason: '',
      cancelError: '',
      cancelling: false,
      reviewTarget: null,
      reviewsLoaded: false,
      reviewedByOrder: {},
      downloading: null
    }
  },
  watch: {
    pageKey() {
      this.shown = this.pageSize
    }
  },
  computed: {
    pagedItems() {
      return firstPage(this.visibleOrders, this.shown)
    },
    moreLabel() {
      return showMoreLabel(this.visibleOrders.length, this.shown, this.pageSize)
    },
    // A new tab or search starts again from the first page
    pageKey() {
      return this.activeTab
    },
    ordersStore() {
      return useOrdersStore()
    },
    orders() {
      return this.ordersStore.orders || []
    },
    counts() {
      const counts = { active: 0, completed: 0, cancelled: 0 }
      this.orders.forEach(order => { counts[orderTab(order.status)] += 1 })
      return counts
    },
    visibleOrders() {
      return this.orders.filter(order => orderTab(order.status) === this.activeTab)
    },
    cancelMode() {
      return this.cancelTarget ? customerCancelOption(this.cancelTarget) : null
    },
    emptyCopy() {
      if (!this.orders.length) {
        return { title: 'No orders yet', message: 'Find a caterer, request a quote and your bookings will show up here.' }
      }
      return EMPTY[this.activeTab]
    }
  },
  async mounted() {
    await this.load()
  },
  methods: {
    formatDate,
    formatRM,
    orderStatus,
    paymentStatus,
    hasReceipt,
    receiptRows,
    async getReceipt(order) {
      this.downloading = order._id
      try {
        await downloadReceipt(order)
      } catch (error) {
        console.error('Receipt failed:', error)
        useToastStore().show("We couldn't create the receipt. Please try again.", 'error')
      } finally {
        this.downloading = null
      }
    },
    async load() {
      this.loading = true
      this.loadError = false
      await this.ordersStore.fetchMyOrders()
      this.loadError = Boolean(this.ordersStore.error)
      this.loading = false
      if (!this.loadError && !this.counts[this.activeTab]) {
        const firstWithOrders = this.tabs.find(tab => this.counts[tab.id])
        if (firstWithOrders) this.activeTab = firstWithOrders.id
      }
      this.loadReviews()
    },
    async loadReviews() {
      try {
        const { data } = await reviewAPI.mine()
        const map = {}
        data.forEach(review => { map[String(review.orderId)] = review.rating })
        this.reviewedByOrder = map
        this.reviewsLoaded = true
      } catch {
        // Without the list we can't tell which orders are reviewed, so the button stays hidden.
        this.reviewsLoaded = false
      }
    },
    orderNumber(order) {
      return order.orderNumber || `#${String(order._id || '').slice(-8).toUpperCase()}`
    },
    catererName(order) {
      return order.providerId?.businessName || 'Caterer'
    },
    reviewedRating(order) {
      return this.reviewedByOrder[String(order._id)] || 0
    },
    menuItems(order) {
      return [...(order.selectedFoods || []), ...(order.selectedDrinks || []), ...(order.selectedCakes || [])]
    },
    cancelOption: customerCancelOption,
    canSendSlip,
    showPaymentBadge(order) {
      return order.status !== 'cancelled' || ['refund_pending', 'refunded'].includes(order.paymentStatus)
    },
    cancelledByText(order) {
      if (order.cancelledBy === 'customer') return 'You cancelled this order'
      if (order.cancelledBy === 'caterer') return `${this.catererName(order)} cancelled this order`
      if (order.cancelledBy === 'system') return 'Cancelled automatically'
      return 'This order was cancelled'
    },
    openCancel(order) {
      this.cancelTarget = order
      this.cancelReason = ''
      this.cancelError = ''
    },
    async confirmCancel() {
      const order = this.cancelTarget
      const reason = this.cancelReason.trim()
      if (this.cancelMode === 'request' && !reason) {
        this.cancelError = 'Tell the caterer why you want to cancel.'
        return
      }
      this.cancelling = true
      try {
        if (this.cancelMode === 'request') {
          await this.ordersStore.requestCancellation(order._id, reason)
          useToastStore().show(`We've asked ${this.catererName(order)} to cancel ${this.orderNumber(order)}.`)
        } else {
          await this.ordersStore.cancelOrder(order._id, reason)
          useToastStore().show(`Order ${this.orderNumber(order)} was cancelled.`)
        }
        this.cancelTarget = null
      } catch (error) {
        useToastStore().show(error.response?.data?.message || "We couldn't cancel this order. Please try again.", 'error')
      } finally {
        this.cancelling = false
      }
    },
    onReviewed(review) {
      this.reviewedByOrder = { ...this.reviewedByOrder, [String(this.reviewTarget._id)]: review?.rating || 0 }
      this.reviewTarget = null
      useToastStore().show('Thanks for your review!')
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

.order__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.order__number {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
}

.order__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.order__caterer {
  margin-top: 10px;
  font-size: var(--cf-text-lg);
}

.order__package {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.order__facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
  padding: 12px 0;
  border-top: 1px solid var(--cf-border-soft);
  border-bottom: 1px solid var(--cf-border-soft);
}

.order__facts dt {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.order__facts dd {
  margin: 2px 0 0;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.order__total {
  color: var(--cf-green-700) !important;
}

.order__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.order__note {
  margin: 0 0 12px;
  padding: 8px 12px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.order__slip {
  margin: 0 0 12px;
}

.detail__reason {
  margin-top: 12px;
}

.order__reviewed {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.order__stars {
  color: var(--cf-amber);
  font-weight: 700;
}

.detail__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 16px;
}

.detail + .detail {
  margin-top: 18px;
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

.detail__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  list-style: none;
}

.detail__tags li {
  padding: 4px 10px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-surface);
  color: var(--cf-text);
  font-size: var(--cf-text-xs);
}

.detail__text {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.detail__charges {
  margin-top: 20px;
}

.detail__total {
  display: flex;
  justify-content: space-between;
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--cf-border);
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
  font-weight: 800;
}

@media (max-width: 479px) {
  .order__facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .order__reviewed {
    margin-left: 0;
  }
}
</style>
