<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Orders</h1>
        <p class="pp-sub">Confirm new bookings, check bank transfers and track each event to delivery.</p>
      </div>
    </header>

    <UiTabs v-model="tab" :tabs="tabs" label="Order status" />

    <div class="pp-toolbar">
      <label class="pp-search">
        <span class="cf-sr-only">Search orders</span>
        <UiIcon name="search" :size="16" />
        <input v-model.trim="search" type="search" placeholder="Search order no., customer or phone" />
      </label>
      <span class="pp-muted">{{ visibleOrders.length }} {{ visibleOrders.length === 1 ? 'order' : 'orders' }}</span>
    </div>

    <UiEmptyState
      v-if="work.error && !work.loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your orders"
      :message="work.error"
    >
      <UiButton :loading="work.loading" @click="work.refresh()">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!work.loaded" class="pp-table-card orders__loading">
      <UiSkeleton v-for="n in 4" :key="n" height="56px" />
    </div>

    <UiEmptyState
      v-else-if="!visibleOrders.length"
      icon="bag"
      :title="search ? 'No orders match your search' : emptyText.title"
      :message="search ? 'Try an order number, a customer name or a phone number.' : emptyText.message"
    />

    <div v-else v-fit-table class="pp-table-card">
      <table class="pp-table">
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Customer</th>
            <th scope="col">Event</th>
            <th scope="col" class="pp-num">Total</th>
            <th scope="col">Status</th>
            <th scope="col"><span class="cf-sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in pagedItems" :key="order._id">
            <td data-label="Order">
              <div>
                <p class="pp-strong pp-nowrap">{{ orderNo(order) }}</p>
                <p class="pp-muted pp-nowrap">Placed {{ formatDate(order.createdAt) }}</p>
              </div>
            </td>
            <td data-label="Customer">
              <div>
                <p class="pp-strong">{{ customerOf(order) }}</p>
                <p class="pp-muted pp-nowrap">{{ order.customerPhone || 'No phone' }}</p>
              </div>
            </td>
            <td data-label="Event">
              <div class="orders__event">
                <p>{{ formatDate(order.eventDate) }}<template v-if="order.eventTime"> · {{ order.eventTime }}</template></p>
                <p class="pp-muted">{{ order.numberOfPax || '—' }} guests · <span class="orders__loc">{{ order.location || 'Location not set' }}</span></p>
              </div>
            </td>
            <td data-label="Total" class="pp-num pp-strong">{{ formatRM(order.totalAmount) }}</td>
            <td data-label="Status">
              <div class="orders__status">
              <div class="orders__badges">
                <UiBadge :tone="providerOrderStatus(order.status).tone">{{ providerOrderStatus(order.status).label }}</UiBadge>
                <UiBadge :tone="paymentStatus(order.paymentStatus).tone">{{ paymentLabel(order.paymentStatus) }}</UiBadge>
                <UiBadge v-if="hasOpenRequest(order)" tone="red">Wants to cancel</UiBadge>
              </div>
              <select
                class="orders__select"
                :value="order.deliveryStatus || 'pending'"
                :disabled="order.status === 'cancelled' || Boolean(busy[order._id])"
                :aria-label="`Delivery status for ${orderNo(order)}`"
                @change="changeDelivery(order, $event)"
              >
                <option v-for="option in deliveryOptions" :key="option.value" :value="option.value">Delivery: {{ option.label }}</option>
              </select>
              </div>
            </td>
            <td data-label="">
              <div class="pp-row-actions">
                <UiButton
                  v-if="order.paymentStatus === 'pending_verification' && order.status !== 'cancelled'"
                  size="sm"
                  variant="secondary"
                  :loading="busy[order._id] === 'payment'"
                  :disabled="Boolean(busy[order._id])"
                  @click="markPaid(order)"
                >
                  Verify payment
                </UiButton>
                <a
                  v-if="order.transferSlip && order.paymentStatus === 'pending_verification'"
                  :href="assetUrl(order.transferSlip.url)"
                  target="_blank"
                  rel="noopener"
                  class="orders__slip"
                >
                  View slip
                </a>
                <UiButton
                  v-else-if="order.paymentStatus === 'refund_pending'"
                  size="sm"
                  variant="secondary"
                  :loading="busy[order._id] === 'refund'"
                  :disabled="Boolean(busy[order._id])"
                  @click="sendRefund(order)"
                >
                  Send refund
                </UiButton>
                <UiButton v-if="reviewLabel(order)" size="sm" variant="secondary" @click="selectedId = order._id">
                  {{ reviewLabel(order) }}
                </UiButton>
                <UiButton
                  v-if="nextOrderStep(order)"
                  size="sm"
                  :loading="busy[order._id] === 'status'"
                  :disabled="Boolean(busy[order._id])"
                  @click="setStatus(order, nextOrderStep(order).status)"
                >
                  {{ nextOrderStep(order).label }}
                </UiButton>
                <UiButton size="sm" variant="ghost" @click="selectedId = order._id">Details</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="moreLabel" class="cf-more">
      <UiButton variant="secondary" @click="shown += pageSize">{{ moreLabel }}</UiButton>
    </div>

    <UiModal :open="Boolean(selected)" :title="selected ? `Order ${orderNo(selected)}` : ''" width="720px" @close="selectedId = ''">
      <template v-if="selected">
        <div class="detail__status">
          <UiBadge :tone="providerOrderStatus(selected.status).tone">{{ providerOrderStatus(selected.status).label }}</UiBadge>
          <UiBadge :tone="paymentStatus(selected.paymentStatus).tone">{{ paymentLabel(selected.paymentStatus) }}</UiBadge>
          <span class="pp-muted">Placed {{ formatDateTime(selected.createdAt) }}</span>
        </div>

        <div v-if="hasOpenRequest(selected)" class="detail__request" role="status">
          <p>
            <strong>{{ customerOf(selected) }} asked to cancel</strong>
            on {{ formatDate(selected.cancellationRequest.requestedAt) }}: “{{ selected.cancellationRequest.reason }}”
          </p>
          <p v-if="selected.paymentStatus === 'paid'" class="pp-muted">
            They've paid, so cancelling means refunding {{ formatRM(selected.totalAmount) }}.
          </p>
          <div class="detail__request-actions">
            <UiButton size="sm" variant="danger" :disabled="Boolean(busy[selected._id])" @click="openCancel(selected, 'Cancelled at your request')">
              Cancel the order
            </UiButton>
            <UiButton size="sm" variant="secondary" :disabled="Boolean(busy[selected._id])" @click="openDecline(selected)">
              Keep the order
            </UiButton>
          </div>
        </div>
        <div v-else-if="selected.status === 'cancelled'" class="detail__request detail__request--done">
          <p>
            <strong>{{ cancelledByText(selected) }}</strong><template v-if="selected.cancelledAt"> on {{ formatDate(selected.cancelledAt) }}</template>.
            <template v-if="selected.cancellationReason">Reason: “{{ selected.cancellationReason }}”</template>
          </p>
        </div>

        <div class="detail__grid">
          <section>
            <h3 class="detail__heading">Customer</h3>
            <dl class="pp-details">
              <div><dt>Name</dt><dd>{{ customerOf(selected) }}</dd></div>
              <div><dt>Phone</dt><dd>{{ selected.customerPhone || '—' }}</dd></div>
              <div><dt>Email</dt><dd>{{ selected.customerEmail || selected.userId?.email || '—' }}</dd></div>
            </dl>
            <UiButton v-if="customerChatLink(selected)" size="sm" variant="secondary" class="detail__verify" :to="customerChatLink(selected)">
              <UiIcon name="chat" :size="14" /> Message customer
            </UiButton>
          </section>
          <section>
            <h3 class="detail__heading">Event</h3>
            <dl class="pp-details">
              <div><dt>Date</dt><dd>{{ formatDate(selected.eventDate) }}</dd></div>
              <div><dt>Time</dt><dd>{{ selected.eventTime || 'Not set' }}</dd></div>
              <div><dt>Guests</dt><dd>{{ selected.numberOfPax || '—' }}</dd></div>
              <div><dt>Location</dt><dd>{{ selected.location || 'Not set' }}</dd></div>
            </dl>
          </section>
          <section>
            <h3 class="detail__heading">Payment</h3>
            <dl class="pp-details">
              <div><dt>Method</dt><dd>{{ paymentMethodLabel(selected.paymentMethod) }}</dd></div>
              <div><dt>Status</dt><dd>{{ paymentLabel(selected.paymentStatus) }}</dd></div>
              <div><dt>Total</dt><dd>{{ formatRM(selected.totalAmount) }}</dd></div>
              <div v-if="selected.paymentMethod === 'manual_transfer'">
                <dt>Transfer slip</dt>
                <dd>
                  <a v-if="selected.transferSlip" :href="assetUrl(selected.transferSlip.url)" target="_blank" rel="noopener" class="orders__slip">
                    View slip
                  </a>
                  <span v-if="selected.transferSlip" class="pp-muted"> · sent {{ formatDateTime(selected.transferSlip.uploadedAt) }}</span>
                  <template v-else>Not sent yet</template>
                </dd>
              </div>
            </dl>
            <UiButton
              v-if="selected.paymentStatus === 'pending_verification' && selected.status !== 'cancelled'"
              size="sm"
              variant="secondary"
              class="detail__verify"
              :loading="busy[selected._id] === 'payment'"
              :disabled="Boolean(busy[selected._id])"
              @click="markPaid(selected)"
            >
              Mark bank transfer as received
            </UiButton>
            <template v-else-if="selected.paymentStatus === 'pending_verification'">
              <p class="detail__pay-note">
                {{ customerOf(selected) }} said they transferred {{ formatRM(selected.totalAmount) }} before the order was cancelled. Did it arrive?
              </p>
              <div class="detail__pay-actions">
                <UiButton
                  size="sm"
                  variant="secondary"
                  :loading="busy[selected._id] === 'payment'"
                  :disabled="Boolean(busy[selected._id])"
                  @click="settleTransfer(selected, true)"
                >
                  It arrived, refund it
                </UiButton>
                <UiButton size="sm" variant="ghost" :disabled="Boolean(busy[selected._id])" @click="settleTransfer(selected, false)">
                  No money came
                </UiButton>
              </div>
            </template>
            <template v-else-if="selected.paymentStatus === 'refund_pending'">
              <p class="detail__pay-note">{{ refundNote(selected) }}</p>
              <UiButton
                size="sm"
                class="detail__verify"
                :loading="busy[selected._id] === 'refund'"
                :disabled="Boolean(busy[selected._id])"
                @click="sendRefund(selected)"
              >
                {{ isOnline(selected) ? 'Send refund' : 'Mark refund as sent' }}
              </UiButton>
            </template>
            <p v-else-if="selected.paymentStatus === 'refunded'" class="detail__pay-note">
              Refunded<template v-if="selected.refundedAt"> on {{ formatDate(selected.refundedAt) }}</template>.
            </p>
          </section>
          <section>
            <h3 class="detail__heading">Progress</h3>
            <UiSelect
              :key="`status-${selectKey}`"
              label="Order status"
              :model-value="selected.status"
              :disabled="isFinished(selected) || Boolean(busy[selected._id])"
              :hint="isFinished(selected) ? `This order is ${selected.status}, so its status is final.` : ''"
              :options="statusOptions"
              @update:model-value="value => settle(changeStatus(selected, value))"
            />
            <p v-if="completionHint(selected)" class="detail__pay-note">{{ completionHint(selected) }}.</p>
            <UiSelect
              :key="`delivery-${selectKey}`"
              label="Delivery"
              :model-value="selected.deliveryStatus || 'pending'"
              :disabled="selected.status === 'cancelled' || Boolean(busy[selected._id])"
              :options="deliveryOptions"
              class="detail__field"
              @update:model-value="value => settle(saveDelivery(selected, value))"
            />
          </section>
        </div>

        <section class="detail__items">
          <h3 class="detail__heading">Menu</h3>
          <p class="pp-strong">{{ selected.packageName || selected.packageId?.name || 'Custom order' }}</p>
          <p v-if="selected.packagePrice" class="pp-muted">
            {{ formatRM(selected.packagePrice) }} per guest × {{ selected.numberOfPax || '—' }} guests (package list price)
          </p>
          <div v-for="group in dishGroups(selected)" :key="group.title" class="detail__dishes">
            <p class="detail__dish-title">{{ group.title }}</p>
            <ul class="detail__chips">
              <li v-for="(dish, index) in group.items" :key="index" class="detail__chip">{{ dish }}</li>
            </ul>
          </div>
          <p v-if="selected.specialRequests" class="detail__notes">
            <strong>Special requests:</strong> {{ selected.specialRequests }}
          </p>
        </section>
      </template>

      <template #footer>
        <UiButton
          v-if="selected && selected.status !== 'cancelled' && selected.status !== 'completed'"
          variant="ghost"
          class="detail__cancel"
          :disabled="Boolean(busy[selected._id])"
          @click="openCancel(selected)"
        >
          Cancel order
        </UiButton>
        <UiButton variant="secondary" @click="print">Print</UiButton>
        <UiButton
          v-if="selected && selected.status !== 'cancelled'"
          variant="secondary"
          :loading="busy[selected._id] === 'packList'"
          :disabled="Boolean(busy[selected._id])"
          @click="openPackList(selected)"
        >
          <UiIcon name="truck" :size="16" /> Pack list
        </UiButton>
        <UiButton
          v-if="selected && nextOrderStep(selected)"
          :loading="busy[selected._id] === 'status'"
          :disabled="Boolean(busy[selected._id])"
          @click="setStatus(selected, nextOrderStep(selected).status)"
        >
          {{ nextOrderStep(selected).label }}
        </UiButton>
      </template>
    </UiModal>

    <UiModal :open="Boolean(cancelTarget)" :title="cancelTarget ? `Cancel ${orderNo(cancelTarget)}?` : ''" width="480px" @close="cancelTarget = null">
      <template v-if="cancelTarget">
        <p class="detail__dialog-text">
          {{ customerOf(cancelTarget) }} will be told the order is cancelled, with your reason.
          <template v-if="cancelTarget.paymentStatus === 'paid'">Their {{ formatRM(cancelTarget.totalAmount) }} then becomes a refund for you to send.</template>
        </p>
        <UiTextarea v-model="cancelReason" label="Reason for the customer" rows="3" maxlength="500" :error="cancelError" />
      </template>
      <template #footer>
        <UiButton variant="secondary" :disabled="cancelBusy" @click="cancelTarget = null">Keep order</UiButton>
        <UiButton variant="danger" :loading="cancelBusy" @click="confirmCancel">Cancel order</UiButton>
      </template>
    </UiModal>

    <UiModal :open="Boolean(declineTarget)" title="Keep this order?" width="480px" @close="declineTarget = null">
      <template v-if="declineTarget">
        <p class="detail__dialog-text">
          {{ customerOf(declineTarget) }} will be told you can't cancel {{ orderNo(declineTarget) }}. The order carries on as planned.
        </p>
        <UiTextarea
          v-model="declineMessage"
          label="Message to the customer (optional)"
          hint="For example, that the ingredients are already bought."
          rows="3"
          maxlength="500"
        />
      </template>
      <template #footer>
        <UiButton variant="secondary" :disabled="declineBusy" @click="declineTarget = null">Back</UiButton>
        <UiButton :loading="declineBusy" @click="confirmDecline">Send reply</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import api, { assetUrl, orderAPI } from '@/services/api'
import { useConfirmStore } from '@/stores/confirm'
import { useProviderWorkStore } from '@/stores/providerWork'
import { useToastStore } from '@/stores/toast'
import { formatDate, formatRM } from '@/utils/format.js'
import { completionBlocker, customerChatLink, matchesOrderTab, nextOrderStep, providerOrderStatus } from '@/utils/providerWork.js'
import { paymentStatus } from '@/utils/statusLabels.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { firstPage, showMoreLabel } from '@/utils/paging.js'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const TABS = [
  { value: 'new', label: 'New' },
  { value: 'active', label: 'In progress' },
  { value: 'payment', label: 'Payments' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' }
]

const EMPTY = {
  new: { title: 'No new orders', message: 'New bookings appear here when customers accept your quotes.' },
  active: { title: 'Nothing in progress', message: 'Confirmed orders you are preparing show up here.' },
  payment: { title: 'No payments to handle', message: 'Bank transfers to check and refunds to send appear here.' },
  completed: { title: 'No completed orders yet', message: 'Finished events are kept here.' },
  cancelled: { title: 'No cancelled orders', message: 'Orders that were called off appear here.' },
  all: { title: 'No orders yet', message: 'Orders appear here once customers accept your quotes and pay.' }
}

const PAYMENT_METHODS = { card: 'Card', fpx: 'FPX online banking', grabpay: 'GrabPay', manual_transfer: 'Bank transfer' }
const ONLINE_METHODS = ['card', 'fpx', 'grabpay']

export default {
  name: 'CateringProviderOrders',
  components: { UiBadge, UiButton, UiEmptyState, UiIcon, UiModal, UiSelect, UiSkeleton, UiTabs, UiTextarea },
  setup() {
    return { work: useProviderWorkStore(), confirm: useConfirmStore(), toast: useToastStore() }
  },
  data() {
    return {
      pageSize: 25,
      shown: 25,
      search: '',
      selectedId: '',
      // orderId -> 'status' | 'payment' | 'delivery' | 'refund' | 'decline' while a request for that order runs
      busy: {},
      cancelTarget: null,
      cancelReason: '',
      cancelError: '',
      declineTarget: null,
      declineMessage: '',
      // Bumped after a dropdown change in the details so it re-renders from the saved value
      selectKey: 0,
      statusOptions: [
        { value: 'pending', label: 'New (awaiting your confirmation)' },
        { value: 'confirmed', label: 'Confirmed' },
        { value: 'preparing', label: 'Preparing' },
        { value: 'completed', label: 'Completed' },
        { value: 'cancelled', label: 'Cancelled' }
      ],
      deliveryOptions: [
        { value: 'pending', label: 'Not started' },
        { value: 'preparing', label: 'Preparing' },
        { value: 'in-transit', label: 'On the way' },
        { value: 'delivered', label: 'Delivered' }
      ]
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
      return `${this.tab}|${this.search}`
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
      if (this.work.orders.some(order => matchesOrderTab(order, 'new'))) return 'new'
      if (this.work.orders.some(order => matchesOrderTab(order, 'payment'))) return 'payment'
      if (this.work.orders.some(order => matchesOrderTab(order, 'active'))) return 'active'
      return 'all'
    },
    tabs() {
      return TABS.map(tab => ({ ...tab, count: this.work.orders.filter(order => matchesOrderTab(order, tab.value)).length }))
    },
    visibleOrders() {
      const term = this.search.toLowerCase()
      return this.work.orders
        .filter(order => matchesOrderTab(order, this.tab))
        .filter(order => !term || [order.orderNumber, this.customerOf(order), order.customerPhone]
          .some(value => String(value || '').toLowerCase().includes(term)))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    },
    selected() {
      return this.work.orders.find(order => order._id === this.selectedId) || null
    },
    emptyText() {
      return EMPTY[this.tab]
    },
    cancelBusy() {
      return Boolean(this.cancelTarget && this.busy[this.cancelTarget._id])
    },
    declineBusy() {
      return Boolean(this.declineTarget && this.busy[this.declineTarget._id])
    }
  },
  watch: {
    pageKey() {
      this.shown = this.pageSize
    },
    // Once orders are in, pin the chosen tab in the address so it doesn't jump after an action.
    'work.loaded': {
      immediate: true,
      handler(loaded) {
        if (loaded && !this.$route.query.tab) this.$router.replace({ query: { ...this.$route.query, tab: this.defaultTab } })
      }
    }
  },
  mounted() {
    if (this.work.loaded) this.work.refresh()
  },
  methods: {
    formatDate,
    formatRM,
    assetUrl,
    customerChatLink,
    nextOrderStep,
    providerOrderStatus,
    paymentStatus,
    orderNo(order) {
      return order.orderNumber || `#${String(order._id || '').slice(-6).toUpperCase()}`
    },
    customerOf(order) {
      return order.customerName || order.userId?.username || 'Customer'
    },
    paymentLabel(status) {
      if (status === 'pending_verification') return 'Transfer to verify'
      if (status === 'refund_pending') return 'Refund to send'
      return paymentStatus(status).label
    },
    isOnline(order) {
      return ONLINE_METHODS.includes(order.paymentMethod)
    },
    hasOpenRequest(order) {
      return Boolean(order?.cancellationRequest) && !this.isFinished(order)
    },
    // A row button that opens the details, for work the details hold
    reviewLabel(order) {
      if (order.status === 'cancelled' && order.paymentStatus === 'pending_verification') return 'Check transfer'
      if (this.hasOpenRequest(order)) return 'Review request'
      return ''
    },
    cancelledByText(order) {
      if (order.cancelledBy === 'customer') return `${this.customerOf(order)} cancelled this order`
      if (order.cancelledBy === 'caterer') return 'You cancelled this order'
      if (order.cancelledBy === 'system') return 'Cancelled automatically'
      return 'This order was cancelled'
    },
    refundNote(order) {
      const amount = formatRM(order.totalAmount)
      if (this.isOnline(order)) return `Sending the refund returns ${amount} to the customer's ${PAYMENT_METHODS[order.paymentMethod]} payment through Stripe.`
      return `Transfer ${amount} back to ${this.customerOf(order)}, then mark the refund as sent here.`
    },
    completionHint(order) {
      return ['confirmed', 'preparing'].includes(order.status) ? completionBlocker(order) : ''
    },
    paymentMethodLabel(method) {
      return PAYMENT_METHODS[method] || 'Card'
    },
    formatDateTime(value) {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      return `${formatDate(value)}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    },
    dishGroups(order) {
      return [
        { title: 'Main dishes', items: order.selectedFoods },
        { title: 'Drinks', items: order.selectedDrinks },
        { title: 'Desserts', items: order.selectedCakes }
      ].filter(group => Array.isArray(group.items) && group.items.length)
    },
    // Swap in the server's copy, keeping populated fields the update response leaves out.
    replaceOrder(updated) {
      const index = this.work.orders.findIndex(order => order._id === updated._id)
      if (index === -1) return
      const current = this.work.orders[index]
      this.work.orders.splice(index, 1, {
        ...current,
        ...updated,
        userId: updated.userId && typeof updated.userId === 'object' ? updated.userId : current.userId,
        packageId: updated.packageId && typeof updated.packageId === 'object' ? updated.packageId : current.packageId,
        providerId: current.providerId
      })
    },
    async run(order, kind, request, successMessage) {
      if (this.busy[order._id]) return false
      this.busy = { ...this.busy, [order._id]: kind }
      try {
        const { data } = await request()
        if (data?.order) this.replaceOrder(data.order)
        this.toast.show(successMessage, 'success')
        return true
      } catch (error) {
        this.toast.show(error.response?.data?.message || "That didn't save. Please try again.", 'error')
        return false
      } finally {
        const { [order._id]: _, ...rest } = this.busy
        this.busy = rest
      }
    },
    // Matches the server: completed and cancelled orders never change status again
    isFinished(order) {
      return ['completed', 'cancelled'].includes(order?.status)
    },
    setStatus(order, status) {
      if (status === 'completed') {
        const blocker = completionBlocker(order)
        if (blocker) {
          this.toast.show(`${blocker}.`, 'error')
          return Promise.resolve(false)
        }
      }
      const label = providerOrderStatus(status).label
      return this.run(order, 'status', () => orderAPI.updateOrderStatus(order._id, status), `${this.orderNo(order)} is now ${label.toLowerCase()}.`)
    },
    async changeStatus(order, status) {
      if (status === order.status) return
      if (status === 'cancelled') return this.openCancel(order)
      await this.setStatus(order, status)
    },
    openCancel(order, reason = '') {
      this.cancelTarget = order
      this.cancelReason = reason
      this.cancelError = ''
    },
    async confirmCancel() {
      const order = this.cancelTarget
      const reason = this.cancelReason.trim()
      if (!reason) {
        this.cancelError = "Tell the customer why you're cancelling."
        return
      }
      const done = await this.run(order, 'status', () => orderAPI.updateOrderStatus(order._id, 'cancelled', { reason }), `${this.orderNo(order)} is cancelled.`)
      if (done) this.cancelTarget = null
    },
    openDecline(order) {
      this.declineTarget = order
      this.declineMessage = ''
    },
    async confirmDecline() {
      const order = this.declineTarget
      const done = await this.run(order, 'decline', () => orderAPI.declineCancellation(order._id, this.declineMessage.trim()),
        `We've told ${this.customerOf(order)} the order goes ahead.`)
      if (done) this.declineTarget = null
    },
    settleTransfer(order, arrived) {
      return arrived
        ? this.run(order, 'payment', () => orderAPI.updatePaymentStatus(order._id, 'refund_pending'), `A refund of ${formatRM(order.totalAmount)} is now due.`)
        : this.run(order, 'payment', () => orderAPI.updatePaymentStatus(order._id, 'pending'), 'Marked as not paid.')
    },
    async sendRefund(order) {
      const amount = formatRM(order.totalAmount)
      const ok = await this.confirm.ask(this.isOnline(order)
        ? {
            title: `Refund ${amount}?`,
            message: `Stripe returns the money to ${this.customerOf(order)}'s ${PAYMENT_METHODS[order.paymentMethod]} payment. It can take 5 to 10 working days to show.`,
            confirmLabel: 'Send refund',
            cancelLabel: 'Not now'
          }
        : {
            title: 'Mark this refund as sent?',
            message: `Only do this once you've transferred ${amount} back to ${this.customerOf(order)}. They'll be told it's on its way.`,
            confirmLabel: 'Mark as sent',
            cancelLabel: 'Not yet'
          })
      if (!ok) return
      await this.run(order, 'refund', () => orderAPI.refundOrder(order._id), `Refund for ${this.orderNo(order)} sent.`)
    },
    async markPaid(order) {
      const ok = await this.confirm.ask({
        title: 'Mark this bank transfer as received?',
        message: `Check that ${formatRM(order.totalAmount)} from ${this.customerOf(order)} has arrived in your account. ${order.transferSlip
          ? `They sent a transfer slip on ${formatDate(order.transferSlip.uploadedAt)}: match it against your bank.`
          : "They haven't sent a transfer slip, so look for the payment by name and amount."} The customer will be told their payment is confirmed.`,
        confirmLabel: 'Mark as paid',
        cancelLabel: 'Not yet'
      })
      if (!ok) return
      await this.run(order, 'payment', () => orderAPI.updatePaymentStatus(order._id, 'paid'), `Payment for ${this.orderNo(order)} marked as received.`)
    },
    saveDelivery(order, deliveryStatus) {
      if (deliveryStatus === (order.deliveryStatus || 'pending')) return Promise.resolve(true)
      return this.run(order, 'delivery', () => orderAPI.updateDeliveryStatus(order._id, deliveryStatus), 'Delivery status updated.')
    },
    async changeDelivery(order, event) {
      const saved = await this.saveDelivery(order, event.target.value)
      // A failed save puts the dropdown back to what the server still has.
      if (!saved) event.target.value = order.deliveryStatus || 'pending'
    },
    async settle(pending) {
      await pending
      this.selectKey += 1
    },
    print() {
      window.print()
    },
    // Starts a draft pack list with this event filled in, or opens the one the order already has
    async openPackList(order) {
      this.busy = { ...this.busy, [order._id]: 'packList' }
      try {
        const { data } = await api.post('/inventory/pack-lists/from-order', { orderId: order._id })
        this.toast.show('Pack list started. Add the equipment you need.', 'success')
        this.$router.push({ path: '/provider/logistics', query: { edit: data._id } })
      } catch (error) {
        const existing = error.response?.status === 409 && error.response.data?.packListId
        if (existing) {
          this.$router.push({ path: '/provider/logistics', query: { edit: existing } })
        } else {
          this.toast.show(error.response?.data?.message || "We couldn't start a pack list. Try again.", 'error')
        }
      } finally {
        const { [order._id]: _done, ...rest } = this.busy
        this.busy = rest
      }
    }
  }
}
</script>

<style scoped>
.orders__loading {
  display: grid;
  gap: 12px;
  padding: 16px;
}

.orders__event p {
  margin: 0;
}

.orders__loc {
  display: inline-block;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: bottom;
  white-space: nowrap;
}

.orders__status {
  display: grid;
  justify-items: start;
  gap: 8px;
}

.orders__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.orders__select {
  padding: 5px 8px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-ink);
  font: inherit;
  font-size: var(--cf-text-xs);
}

.pp-table-card--stacked .orders__status {
  justify-items: end;
}

.pp-table-card--stacked .orders__badges {
  justify-content: flex-end;
}

.orders__select:focus-visible {
  border-color: var(--cf-green-600);
  outline: none;
  box-shadow: var(--cf-focus);
}

.orders__select:disabled {
  background: var(--cf-surface);
  color: var(--cf-muted);
}

.detail__status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
}

.detail__grid {
  display: grid;
  gap: 18px;
}

@media (min-width: 640px) {
  .detail__grid {
    grid-template-columns: 1fr 1fr;
  }
}

.detail__grid > section,
.detail__items {
  padding: 16px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius);
}

.detail__heading {
  margin-bottom: 10px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.detail__verify {
  margin-top: 12px;
}

.detail__field {
  margin-top: 10px;
}

.detail__items {
  margin-top: 18px;
}

.detail__dishes {
  margin-top: 12px;
}

.detail__dish-title {
  margin-bottom: 6px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.detail__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  list-style: none;
}

.detail__chip {
  padding: 3px 10px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-surface);
  color: var(--cf-text);
  font-size: var(--cf-text-xs);
}

.detail__notes {
  margin-top: 14px;
  padding: 12px;
  border-radius: var(--cf-radius-sm);
  background: #fffbeb;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.orders__slip {
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  white-space: nowrap;
}

.detail__request {
  display: grid;
  gap: 6px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border: 1px solid #fecaca;
  border-radius: var(--cf-radius-sm);
  background: #fef2f2;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.detail__request--done {
  border-color: var(--cf-border);
  background: var(--cf-surface);
}

.detail__request-actions,
.detail__pay-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.detail__pay-note {
  margin-top: 10px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  line-height: 1.5;
}

.detail__dialog-text {
  margin-bottom: 12px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
}

.detail__cancel {
  margin-right: auto;
  color: var(--cf-danger);
}

@media print {
  .detail__cancel {
    display: none;
  }
}
</style>
