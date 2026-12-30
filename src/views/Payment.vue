<template>
  <div class="cf-container cf-page">
    <nav class="crumbs" aria-label="Breadcrumb">
      <router-link to="/quotations">My quotations</router-link>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Payment</span>
    </nav>
    <h1 class="pay__title">Confirm and pay</h1>
    <p class="pay__sub">Pay for your accepted quote to confirm the booking with your caterer.</p>

    <div class="pay">
      <section class="pay__methods" aria-labelledby="pay-method-title">
        <UiCard>
          <h2 id="pay-method-title" class="pay__heading">Payment method</h2>
          <fieldset class="methods">
            <legend class="cf-sr-only">Choose how to pay</legend>
            <label
              v-for="method in methods"
              :key="method.value"
              :class="['method', { 'is-selected': paymentMethod === method.value, 'is-disabled': method.online && !stripe }]"
            >
              <input v-model="paymentMethod" type="radio" :value="method.value" :disabled="method.online && !stripe" class="cf-sr-only" />
              <span class="method__icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path v-for="(d, i) in method.icon" :key="i" :d="d" />
                </svg>
              </span>
              <span class="method__text">
                <span class="method__name">{{ method.label }}</span>
                <span class="method__desc">{{ method.online && !stripe ? 'Unavailable right now' : method.desc }}</span>
              </span>
              <span class="method__check" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              </span>
            </label>
          </fieldset>

          <div v-if="paymentMethod === 'card'" class="method-detail">
            <UiInput v-model="cardDetails.name" label="Name on card" autocomplete="cc-name" placeholder="As printed on the card" />
            <div class="cf-field">
              <span class="cf-field__label">Card details</span>
              <div id="card-element" class="card-element"></div>
              <p v-if="cardError" class="cf-field__error" role="alert">{{ cardError }}</p>
            </div>
          </div>

          <div v-else-if="paymentMethod === 'fpx'" class="method-detail">
            <UiSelect v-model="fpxBank" label="Your bank">
              <option value="">Choose your bank</option>
              <option value="maybank2u">Maybank</option>
              <option value="cimb">CIMB Bank</option>
              <option value="public_bank">Public Bank</option>
              <option value="rhb">RHB Bank</option>
              <option value="hong_leong_bank">Hong Leong Bank</option>
              <option value="ambank">AmBank</option>
              <option value="bsn">Bank Simpanan Nasional</option>
            </UiSelect>
            <p class="cf-alert cf-alert--info">You'll be taken to your bank's secure page to approve the payment, then brought back here.</p>
          </div>

          <div v-else-if="paymentMethod === 'ewallet'" class="method-detail">
            <p class="cf-alert cf-alert--info">You'll be taken to GrabPay to approve the payment, then brought back here.</p>
          </div>

          <div v-else-if="paymentMethod === 'qr'" class="method-detail">
            <div v-if="isLoadingProvider" class="bank">
              <UiSkeleton height="14px" width="40%" />
              <UiSkeleton height="14px" width="70%" style="margin-top:10px" />
              <UiSkeleton height="14px" width="60%" style="margin-top:10px" />
            </div>
            <template v-else-if="hasBankDetails">
              <div class="bank">
                <div v-if="providerDetails.bankQr && !isBankQrPdf" class="bank__qr">
                  <img :src="providerDetails.bankQr" :alt="`Bank QR code for ${catererName}`" width="180" height="180" />
                </div>
                <a v-else-if="providerDetails.bankQr && isBankQrPdf" :href="providerDetails.bankQr" target="_blank" rel="noopener" class="bank__link">
                  Open the caterer's QR code (PDF)
                </a>
                <dl class="bank__rows">
                  <div><dt>Bank</dt><dd>{{ providerDetails.bankName || 'Not provided' }}</dd></div>
                  <div><dt>Account name</dt><dd>{{ providerDetails.accountHolderName || 'Not provided' }}</dd></div>
                  <div><dt>Account number</dt><dd>{{ providerDetails.bankAccount || 'Not provided' }}</dd></div>
                </dl>
              </div>
              <p class="cf-alert cf-alert--info">
                Transfer exactly <strong>{{ formatRM(orderData.total) }}</strong>, then press Pay to tell the caterer.
                They'll confirm once the money arrives.
              </p>
            </template>
            <p v-else class="cf-alert cf-alert--warning">
              {{ providerDetails ? "This caterer hasn't added bank details yet." : "We couldn't load the caterer's bank details." }}
              Message them from the <router-link to="/chat">chat page</router-link> before transferring, then press Pay to place your order.
            </p>
          </div>
        </UiCard>

        <p class="trust">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
          Secure payment · Powered by Stripe
        </p>
      </section>

      <aside class="pay__summary" aria-labelledby="pay-summary-title">
        <UiCard>
          <h2 id="pay-summary-title" class="pay__heading">Order summary</h2>
          <p class="summary__caterer">{{ catererName }}</p>
          <p class="summary__package">{{ orderData.packageName || 'Custom quotation' }}</p>
          <ul class="summary__facts">
            <li><UiIcon name="calendar" :size="16" /> {{ formatDate(orderData.eventDate) }}{{ orderData.eventTime ? ` · ${orderData.eventTime}` : '' }}</li>
            <li><UiIcon name="users" :size="16" /> {{ orderData.numberOfGuests }} guests</li>
            <li v-if="orderData.eventLocation"><UiIcon name="map-pin" :size="16" /> <span class="summary__loc">{{ orderData.eventLocation }}</span></li>
          </ul>
          <dl class="summary__prices">
            <div><dt>Quoted amount</dt><dd>{{ formatRM(orderData.subtotal) }}</dd></div>
            <div><dt>Service fee (5%)</dt><dd>{{ formatRM(orderData.serviceFee) }}</dd></div>
            <div><dt>Delivery</dt><dd>{{ formatRM(orderData.deliveryFee) }}</dd></div>
            <div class="summary__total"><dt>Total</dt><dd>{{ formatRM(orderData.total) }}</dd></div>
          </dl>

          <p v-if="paymentError" class="cf-alert cf-alert--error summary__error" role="alert">{{ paymentError }}</p>

          <UiButton size="lg" block :loading="isProcessing" :disabled="!canPay" @click="processPayment">
            Pay {{ formatRM(orderData.total) }}
          </UiButton>
          <p class="summary__note">{{ orderData.quotationNumber ? `Quote ${orderData.quotationNumber}` : '' }}</p>
        </UiCard>
      </aside>
    </div>
  </div>
</template>

<script>
import { useOrdersStore } from '@/stores/orders'
import { useAuthStore } from '@/stores/auth'
import api, { orderAPI, paymentAPI } from '@/services/api'
import { payByCard } from '@/utils/orderActions.js'
import { formatDate, formatRM } from '@/utils/format.js'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

import { loadStripe } from '@stripe/stripe-js'

// Stripe publishable (test) key; override with VITE_STRIPE_PUBLISHABLE_KEY in .env
const STRIPE_PUBLISHABLE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ||
  'pk_test_51TQrGhB8ZaIWMBPR0ob61zDhxXT0PWc8JIMAKwJryEdjj9GDmYncICh1MOSY3iLfo1l3zfoQxFGLYyqZBPofULC000edU8MPfx'

const METHODS = [
  { value: 'card', label: 'Credit or debit card', desc: 'Visa, Mastercard', online: true,
    icon: ['M3 5h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M1 10h22'] },
  { value: 'fpx', label: 'Online banking (FPX)', desc: 'Maybank2u, CIMB Clicks and more', online: true,
    icon: ['M3 10l9-6 9 6', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M3 20h18'] },
  { value: 'ewallet', label: 'GrabPay', desc: 'Pay with your GrabPay wallet', online: true,
    icon: ['M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', 'M12 18h.01'] },
  { value: 'qr', label: 'Bank transfer', desc: "Transfer to the caterer's account or scan their QR", online: false,
    icon: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h3v3h-3z', 'M20 20h1v1h-1z'] }
]

export default {
  components: { UiButton, UiCard, UiIcon, UiInput, UiSelect, UiSkeleton },
  data() {
    return {
      paymentMethod: 'card',
      cardDetails: {
        name: '',
      },
      fpxBank: '',
      methods: METHODS,
      orderData: {},
      paymentError: '',
      cardError: '',
      isProcessing: false,
      stripe: null,
      cardElement: null,
      providerDetails: null,
      isLoadingProvider: false
    }
  },
  computed: {
    canPay() {
      if (this.paymentMethod === 'card') {
        return this.cardDetails.name !== ''
      } else if (this.paymentMethod === 'fpx') {
        return this.fpxBank !== ''
      } else if (this.paymentMethod === 'ewallet') {
        return Boolean(this.stripe)
      } if (this.paymentMethod === 'qr') return true
      return false
    },
    catererName() {
      return this.orderData.providerName || this.providerDetails?.businessName || 'Your caterer'
    },
    hasBankDetails() {
      const d = this.providerDetails
      return Boolean(d && (d.bankQr || d.bankAccount || d.bankName))
    },
    isBankQrPdf() {
      return Boolean(this.providerDetails?.bankQr?.startsWith('data:application/pdf'))
    }
  },
  watch: {
    paymentMethod(newVal, oldVal) {
      this.paymentError = ''
      // The card field's container is removed when another method is picked, so detach it first.
      if (oldVal === 'card' && this.cardElement) this.cardElement.unmount()
      if (newVal === 'card') {
        this.$nextTick(() => {
          if (this.cardElement) {
            this.cardElement.mount('#card-element');
          }
        });
      }
    }
  },
  methods: {
    formatDate,
    formatRM,

    async fetchProviderDetails() {
      this.isLoadingProvider = true;
      try {
        const providerId = this.orderData?.providerId?._id || this.orderData?.providerId
        if (!providerId) {
          this.providerDetails = null
          return
        }

        const response = await api.get(`/provider/public/${providerId}`)
        this.providerDetails = response.data.profile || response.data
      } catch (error) {
        console.error("Failed to load provider bank details", error);
      } finally {
        this.isLoadingProvider = false;
      }
    },

    async processPayment() {
      this.isProcessing = true;
      this.paymentError = '';

      try {
        const ordersStore = useOrdersStore();
        const authStore = useAuthStore();

        if (!this.orderData.providerId) throw new Error('Provider ID missing.');
        if (!this.orderData.quotationId) throw new Error('Quotation reference missing. Please accept a quotation first.');

        // Validation checks
        if (this.paymentMethod === 'card' && !this.cardDetails.name) throw new Error("Please enter cardholder name.");
        if (this.paymentMethod === 'fpx' && !this.fpxBank) throw new Error("Please select a bank.");

        // 1. Prepare the order payload. The server works out the price, pax and
        //    payment status itself from the accepted quotation and Stripe.
        const orderPayload = {
          quotationId: this.orderData.quotationId,
          packageId: this.orderData.packageId,
          packageName: this.orderData.packageName,
          eventDate: this.orderData.eventDate,
          eventTime: this.orderData.eventTime,
          location: this.orderData.eventLocation,
          customerName: this.orderData.fullName,
          customerPhone: this.orderData.phone,
          customerEmail: this.orderData.email || authStore.user?.email,
          selectedFoods: this.orderData.selectedFoods || [],
          selectedDrinks: this.orderData.selectedDrinks || [],
          selectedCakes: this.orderData.selectedCakes || [],
          specialRequests: this.orderData.notes || ''
        };

        const finishOrder = () => {
          sessionStorage.removeItem('quotationOrder');
        };

        // --- PATH 1: MANUAL QR / BANK TRANSFER (no Stripe involved) ---
        if (this.paymentMethod === 'qr') {
          orderPayload.paymentMethod = 'manual_transfer';
          const order = await ordersStore.createOrder(orderPayload);
          finishOrder();

          this.isProcessing = false;
          this.$router.push({ name: 'PaymentSuccess', params: { orderId: order._id || order.id } });
          return;
        }

        // 2. Online payments: ask the backend for a PaymentIntent for this quotation
        if (!this.stripe) throw new Error('Online payment is unavailable right now. Please use bank transfer.');

        const { data: intent } = await paymentAPI.createPaymentIntent(this.orderData.quotationId, this.paymentMethod);
        orderPayload.paymentIntentId = intent.paymentIntentId;

        // --- PATH 2: CARD PAYMENT (Instant) ---
        // The order is saved before the card is charged. If the card is declined, paying again
        // replaces that unpaid order on the server.
        if (this.paymentMethod === 'card') {
          orderPayload.paymentMethod = 'card';
          const order = await payByCard({
            createOrder: () => ordersStore.createOrder(orderPayload),
            confirmCard: () => this.stripe.confirmCardPayment(intent.clientSecret, {
              payment_method: {
                card: this.cardElement,
                billing_details: { name: this.cardDetails.name, email: orderPayload.customerEmail }
              }
            }),
            verify: id => orderAPI.verifyPayment(id)
          });
          finishOrder();

          this.isProcessing = false;
          this.$router.push({ name: 'PaymentSuccess', params: { orderId: order._id || order.id } });
          return;
        }

        // --- PATH 3 & 4: FPX / GRABPAY REDIRECT FLOWS ---
        // Save the order first as 'pending'; PaymentSuccess verifies it with the server on return.
        orderPayload.paymentMethod = this.paymentMethod === 'fpx' ? 'fpx' : 'grabpay';
        const order = await ordersStore.createOrder(orderPayload);
        finishOrder();

        const routeInfo = this.$router.resolve({ name: 'PaymentSuccess', params: { orderId: order._id || order.id } });
        const returnUrl = `${window.location.origin}${routeInfo.href}`;

        const { error } = this.paymentMethod === 'fpx'
          ? await this.stripe.confirmFpxPayment(intent.clientSecret, {
              payment_method: { fpx: { bank: this.fpxBank } },
              return_url: returnUrl
            })
          : await this.stripe.confirmGrabPayPayment(intent.clientSecret, {
              return_url: returnUrl
            });

        if (error) throw new Error(error.message);

      } catch (error) {
        console.error('Payment error:', error);
        this.paymentError = error.response?.data?.message || error.message || 'Payment failed. Please try again.';
        this.isProcessing = false;
      }
    }
  },

  async mounted() {
    const checkoutData = sessionStorage.getItem('checkoutData')
    if (checkoutData) {
      this.orderData = JSON.parse(checkoutData)
      this.fetchProviderDetails()
    } else {
      this.$router.push('/quotations')
      return;
    }

    try {
      this.stripe = await loadStripe(STRIPE_PUBLISHABLE_KEY);
    } catch (error) {
      // e.g. offline: Stripe.js could not be loaded. Bank transfer / QR still works.
      console.error('Failed to load Stripe:', error);
      this.stripe = null;
    }
    if (!this.stripe) {
      this.paymentMethod = 'qr';
      return;
    }
    const elements = this.stripe.elements();

    this.cardElement = elements.create('card', {
      style: {
        base: {
          fontSize: '15px',
          color: '#0f172a',
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
          '::placeholder': { color: '#94a3b8' },
        },
      },
    });

    this.cardElement.on('change', (event) => {
      this.cardError = event.error ? event.error.message : '';
    });

    this.$nextTick(() => {
      if (this.paymentMethod === 'card') {
        this.cardElement.mount('#card-element');
      }
    });
  }
}
</script>

<style scoped>
.crumbs {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.crumbs a {
  color: var(--cf-muted);
  text-decoration: none;
}

.crumbs a:hover {
  color: var(--cf-green-700);
}

.pay__title {
  font-size: var(--cf-text-2xl);
}

.pay__sub {
  margin-top: 4px;
  color: var(--cf-muted);
}

.pay {
  display: grid;
  gap: 20px;
  margin-top: 24px;
}

.pay__heading {
  margin-bottom: 14px;
  font-size: var(--cf-text-md);
}

.methods {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}

.method {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1.5px solid var(--cf-border);
  border-radius: var(--cf-radius);
  cursor: pointer;
  transition: border-color 0.15s var(--cf-ease), background 0.15s var(--cf-ease);
}

.method:hover {
  border-color: var(--cf-green-600);
}

.method:focus-within {
  box-shadow: var(--cf-focus);
}

.method.is-selected {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.method.is-disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.method.is-disabled:hover {
  border-color: var(--cf-border);
}

.method__icon {
  display: grid;
  flex: none;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  color: var(--cf-text);
}

.method.is-selected .method__icon {
  background: var(--cf-white);
  color: var(--cf-green-700);
}

.method__text {
  flex: 1;
  min-width: 0;
}

.method__name {
  display: block;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.method__desc {
  display: block;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.method__check {
  display: grid;
  flex: none;
  width: 22px;
  height: 22px;
  place-items: center;
  border: 1.5px solid var(--cf-border);
  border-radius: var(--cf-radius-pill);
  color: transparent;
}

.method.is-selected .method__check {
  border-color: var(--cf-green-600);
  background: var(--cf-green-600);
  color: var(--cf-white);
}

.method-detail {
  display: grid;
  gap: 14px;
  margin-top: 18px;
  padding-top: 18px;
  border-top: 1px solid var(--cf-border-soft);
}

.card-element {
  padding: 13px 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  background: var(--cf-white);
}

.bank {
  display: grid;
  gap: 14px;
  padding: 16px;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
}

.bank__qr {
  display: flex;
  justify-content: center;
}

.bank__qr img {
  width: 180px;
  height: 180px;
  object-fit: contain;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
}

.bank__link {
  color: var(--cf-green-700);
  font-weight: 600;
}

.bank__rows {
  display: grid;
  gap: 6px;
}

.bank__rows > div,
.summary__prices > div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: var(--cf-text-sm);
}

.bank__rows dt,
.summary__prices dt {
  color: var(--cf-muted);
}

.bank__rows dd,
.summary__prices dd {
  margin: 0;
  color: var(--cf-ink);
  font-weight: 600;
  text-align: right;
  overflow-wrap: anywhere;
}

.trust {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 12px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.summary__caterer {
  color: var(--cf-ink);
  font-weight: 700;
}

.summary__package {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.summary__facts {
  display: grid;
  gap: 6px;
  margin: 14px 0;
  list-style: none;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.summary__facts li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.summary__facts .ui-icon {
  flex: none;
  margin-top: 2px;
  color: var(--cf-muted);
}

.summary__loc {
  overflow-wrap: anywhere;
}

.summary__prices {
  display: grid;
  gap: 8px;
  margin-bottom: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--cf-border-soft);
}

.summary__prices .summary__total {
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--cf-border);
  font-size: var(--cf-text-md);
}

.summary__total dt,
.summary__total dd {
  color: var(--cf-ink) !important;
  font-weight: 800 !important;
}

.summary__error {
  margin-bottom: 12px;
}

.summary__note {
  margin-top: 10px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  text-align: center;
}

@media (min-width: 1024px) {
  .pay {
    grid-template-columns: minmax(0, 1fr) 380px;
    align-items: start;
    gap: 28px;
  }

  .pay__summary {
    position: sticky;
    top: 88px;
  }
}
</style>
