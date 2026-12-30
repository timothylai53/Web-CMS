<template>
  <div class="cf-container cf-page">
    <UiCard class="done">
      <div v-if="loading" class="done__loading" role="status">
        <UiSkeleton width="64px" height="64px" radius="999px" style="margin:0 auto" />
        <p>Checking your payment…</p>
      </div>
      <template v-else-if="notFound">
        <div class="done__icon done__icon--wait" aria-hidden="true">
          <UiIcon name="search" :size="32" />
        </div>
        <h1 class="done__title">We couldn't find this order</h1>
        <p class="done__sub">The link may be wrong, or the order belongs to another account. All your orders are listed in My orders.</p>
        <div class="done__actions done__actions--spaced">
          <UiButton to="/orders" size="lg">View my orders</UiButton>
          <UiButton to="/" variant="secondary" size="lg">Back to home</UiButton>
        </div>
      </template>
      <template v-else>
        <div :class="['done__icon', isPaid ? 'done__icon--ok' : 'done__icon--wait']" aria-hidden="true">
          <UiIcon :name="isPaid ? 'check' : 'clock'" :size="32" />
        </div>
        <h1 class="done__title">{{ statusText.title }}</h1>
        <p class="done__sub">{{ statusText.subtitle }}</p>

        <dl class="done__rows">
          <div><dt>Order</dt><dd>{{ orderNumber || 'Being created' }}</dd></div>
          <div><dt>Payment</dt><dd><UiBadge :tone="badge.tone">{{ badge.label }}</UiBadge></dd></div>
          <div><dt>Confirmation sent to</dt><dd>{{ userEmail }}</dd></div>
        </dl>

        <TransferSlipUpload
          v-if="order && canSendSlip(order)"
          :order="order"
          :caterer-name="order.providerId?.businessName || 'the caterer'"
          class="done__slip"
          @uploaded="order = { ...$event, providerId: order.providerId }"
        />

        <div class="done__actions">
          <UiButton to="/orders" size="lg">View my orders</UiButton>
          <UiButton v-if="order && hasReceipt(order)" variant="secondary" size="lg" :loading="downloading" @click="getReceipt">
            <UiIcon name="download" :size="18" /> Download receipt
          </UiButton>
          <UiButton v-else to="/" variant="secondary" size="lg">Back to home</UiButton>
        </div>
      </template>
    </UiCard>
  </div>
</template>

<script>
import { orderAPI } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { paymentStatus } from '@/utils/statusLabels.js'
import { hasReceipt, downloadReceipt } from '@/utils/receipt.js'
import { useToastStore } from '@/stores/toast'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import TransferSlipUpload from '@/components/TransferSlipUpload.vue'
import { canSendSlip } from '@/utils/orderActions.js'

export default {
  components: { TransferSlipUpload, UiBadge, UiButton, UiCard, UiIcon, UiSkeleton },
  data() {
    return {
      loading: true,
      notFound: false,
      orderNumber: '',
      userEmail: '',
      paymentStatus: 'paid',
      order: null,
      downloading: false
    }
  },
  computed: {
    isPaid() {
      return this.paymentStatus === 'paid'
    },
    badge() {
      return paymentStatus(this.paymentStatus)
    },
    statusText() {
      if (this.paymentStatus === 'pending_verification') {
        return {
          title: 'Order placed',
          subtitle: "We've told the caterer about your bank transfer. They'll confirm your booking once the money arrives.",
          badge: 'Awaiting Verification'
        }
      }
      if (this.paymentStatus === 'pending') {
        return {
          title: 'Payment processing',
          subtitle: "Your order is saved but the payment isn't confirmed yet. We'll update My orders as soon as it is.",
          badge: 'Payment Pending'
        }
      }
      return {
        title: 'Payment successful',
        subtitle: 'Thanks for booking with CaterFlow. Your caterer has been notified.',
        badge: 'Paid'
      }
    }
  },
  async mounted() {
    const orderId = this.$route.params.orderId
    const authStore = useAuthStore()

    this.userEmail = authStore.user?.email || 'your email'

    if (orderId) {
      try {
        // Ask the server to re-check the payment with Stripe
        // (needed after FPX / GrabPay redirects back to this page)
        const { data } = await orderAPI.verifyPayment(orderId)
        const order = data.order
        this.order = order
        this.orderNumber = order.orderNumber || ''
        this.paymentStatus = order.paymentStatus || 'pending'
      } catch (error) {
        console.error('Failed to load order:', error)
        const status = error.response?.status
        if (status === 400 || status === 403 || status === 404) this.notFound = true
        else this.paymentStatus = 'pending'
      }
    }
    
    this.loading = false

    // Clear checkout data
    sessionStorage.removeItem('checkoutData')
    sessionStorage.removeItem('quotationOrder')
  },
  methods: {
    canSendSlip,
    hasReceipt,
    async getReceipt() {
      this.downloading = true
      try {
        await downloadReceipt(this.order)
      } catch (error) {
        console.error('Receipt failed:', error)
        useToastStore().show("We couldn't create the receipt. Please try again.", 'error')
      } finally {
        this.downloading = false
      }
    }
  }
}
</script>

<style scoped>
.done {
  max-width: 560px;
  margin: 0 auto;
  padding: 40px 28px !important;
  text-align: center;
}

.done__loading {
  display: grid;
  gap: 16px;
  color: var(--cf-muted);
}

.done__icon {
  display: grid;
  width: 64px;
  height: 64px;
  margin: 0 auto 18px;
  place-items: center;
  border-radius: var(--cf-radius-pill);
}

.done__icon--ok {
  background: var(--cf-green-100);
  color: var(--cf-green-700);
}

.done__icon--wait {
  background: #fef3c7;
  color: #92400e;
}

.done__title {
  font-size: var(--cf-text-2xl);
}

.done__sub {
  max-width: 420px;
  margin: 8px auto 0;
  color: var(--cf-text);
}

.done__rows {
  display: grid;
  gap: 10px;
  margin: 28px 0;
  padding: 16px;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
  text-align: left;
}

.done__rows > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: var(--cf-text-sm);
}

.done__rows dt {
  color: var(--cf-muted);
}

.done__rows dd {
  margin: 0;
  color: var(--cf-ink);
  font-weight: 600;
  overflow-wrap: anywhere;
  text-align: right;
}

.done__actions--spaced {
  margin-top: 28px;
}

.done__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

@media (max-width: 479px) {
  .done__actions > * {
    width: 100%;
  }
}
.done__slip {
  margin-bottom: 20px;
}
</style>
