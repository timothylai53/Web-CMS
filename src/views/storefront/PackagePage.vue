<template>
  <div class="package-page">
    <div v-if="state === 'loading'" class="cf-container cf-page pkg-layout">
      <div style="display:grid;gap:16px">
        <UiSkeleton height="auto" radius="16px" style="aspect-ratio:16/9" />
        <UiSkeleton height="32px" width="60%" />
        <UiSkeleton height="16px" width="40%" />
      </div>
      <UiSkeleton height="420px" radius="16px" />
    </div>

    <div v-else-if="state === 'missing'" class="cf-container cf-page">
      <UiEmptyState icon="search" title="Package not found" message="This package may have been removed or the link is wrong.">
        <UiButton to="/caterers">Browse caterers</UiButton>
      </UiEmptyState>
    </div>
    <div v-else-if="state === 'error'" class="cf-container cf-page">
      <UiEmptyState icon="x" tone="error" title="We couldn't load this package" message="Check your connection and try again.">
        <UiButton @click="load">Retry</UiButton>
      </UiEmptyState>
    </div>

    <div v-else class="cf-container cf-page">
      <nav class="crumbs" aria-label="Breadcrumb">
        <RouterLink to="/caterers">Caterers</RouterLink>
        <UiIcon name="chevron-right" :size="14" />
        <RouterLink v-if="catererId" :to="`/caterers/${catererId}`">{{ catererName }}</RouterLink>
        <UiIcon v-if="catererId" name="chevron-right" :size="14" />
        <span aria-current="page">{{ pkg.name }}</span>
      </nav>

      <div class="pkg-layout">
        <!-- Package details and dish choices -->
        <div class="pkg-main">
          <div class="pkg-media">
            <img v-if="imageSrc && !imageFailed" :src="imageSrc" :alt="pkg.name" @error="imageFailed = true" />
            <div v-else class="pkg-media__fallback" aria-hidden="true"><UiIcon name="receipt" :size="48" /></div>
          </div>

          <header class="pkg-head">
            <RouterLink v-if="catererId" :to="`/caterers/${catererId}`" class="pkg-caterer">
              <UiAvatar :src="catererLogo" :name="catererName" :size="28" shape="rounded" />
              <span>{{ catererName }}</span>
            </RouterLink>
            <h1 class="cf-h2">{{ pkg.name }}</h1>
            <div class="pkg-price">
              <strong>{{ formatRM(pkg.price) }}</strong>
              <span>{{ lumpSum ? 'fixed price' : 'per guest' }}</span>
              <UiBadge v-if="lumpSum" tone="amber">Fixed price set</UiBadge>
            </div>
            <ul class="pkg-facts">
              <li><UiIcon name="users" :size="18" /> {{ paxText }}</li>
              <li v-if="discountText"><UiIcon name="check" :size="18" /> {{ discountText }}</li>
            </ul>
            <p v-if="pkg.description" class="pkg-description">{{ pkg.description }}</p>
          </header>

          <section class="pkg-section">
            <h2 class="cf-h4">What's included</h2>
            <ul class="included">
              <li><strong>2</strong> rice choices</li>
              <li><strong>{{ limits.mains }}</strong> main dishes</li>
              <li><strong>{{ limits.sides }}</strong> side dishes</li>
              <li><strong>{{ limits.drinks }}</strong> drinks</li>
              <li><strong>{{ limits.desserts }}</strong> desserts</li>
            </ul>
            <div v-if="pkg.waitersAvailable || pkg.venueAvailable" class="addons-info">
              <p v-if="pkg.waitersAvailable">
                <UiIcon name="user" :size="16" />
                Optional waiter service: {{ pkg.waiterQuantity || 0 }} waiters × {{ formatRM(pkg.waiterFee || 0) }}
              </p>
              <p v-if="pkg.venueAvailable">
                <UiIcon name="map-pin" :size="16" />
                Optional venue: {{ formatRM(pkg.venueFee || 0) }}
              </p>
            </div>
          </section>

          <section class="pkg-section">
            <div class="pkg-section__head">
              <h2 class="cf-h4">Choose your dishes</h2>
              <p class="cf-muted cf-small">Optional. Tell the caterer what you'd like; they confirm everything in the quote.</p>
            </div>
            <p v-if="!foodGroups.some(group => group.items.length)" class="cf-alert cf-alert--info">
              This caterer hasn't listed individual dishes for this package yet. Add your preferences in the remarks.
            </p>
            <div v-for="group in foodGroups" v-show="group.items.length" :key="group.key" class="food-group">
              <div class="food-group__head">
                <h3>{{ group.title }}</h3>
                <span :class="['food-group__count', { 'is-full': form[group.key].length >= group.limit }]">
                  {{ form[group.key].length }} / {{ group.limit }} chosen
                </span>
              </div>
              <div class="food-grid">
                <button
                  v-for="food in group.items"
                  :key="food._id"
                  type="button"
                  :class="['food', { 'is-on': isPicked(group.key, food.name) }]"
                  :aria-pressed="isPicked(group.key, food.name) ? 'true' : 'false'"
                  :disabled="!isPicked(group.key, food.name) && form[group.key].length >= group.limit"
                  @click="toggleFood(group, food.name)"
                >
                  <span class="food__img">
                    <img v-if="food.image" :src="assetUrl(food.image)" :alt="''" loading="lazy" />
                    <UiIcon v-else name="receipt" :size="20" />
                  </span>
                  <span class="food__name">{{ food.name }}</span>
                  <span class="food__check" aria-hidden="true"><UiIcon name="check" :size="14" /></span>
                </button>
              </div>
            </div>
          </section>
        </div>

        <!-- Quote request panel -->
        <aside class="pkg-panel" aria-label="Request a quote">
          <form class="quote" novalidate @submit.prevent="requestQuote">
            <h2 class="cf-h4">Request a free quote</h2>
            <p class="cf-muted cf-small">No payment now. The caterer replies with a final price.</p>

            <div class="quote__row">
              <UiInput id="q-date" v-model="form.eventDate" label="Event date" type="date" :min="firstBookableDay" :error="errors.eventDate || dateProblem" />
              <UiInput id="q-time" v-model="form.eventTime" label="Time" type="time" :error="errors.eventTime" />
            </div>
            <p v-if="closedSoon.length" class="quote__closed">
              <UiIcon name="calendar" :size="14" />
              <span>
                Not available:
                <template v-for="(day, index) in closedSoon" :key="day.date">{{ index ? ', ' : '' }}{{ day.label }} ({{ day.reason.toLowerCase() }})</template>
              </span>
            </p>
            <UiInput
              id="q-location"
              v-model.trim="form.location"
              label="Event location"
              maxlength="300"
              placeholder="Full address of the event"
              :error="errors.location"
            />

            <div class="cf-field">
              <label class="cf-field__label" for="q-guests">Number of guests</label>
              <div class="stepper">
                <button type="button" class="stepper__btn" aria-label="10 fewer guests" @click="stepGuests(-10)">
                  <UiIcon name="minus" :size="18" />
                </button>
                <input
                  id="q-guests"
                  v-model.number="form.guests"
                  class="stepper__input"
                  type="number"
                  min="1"
                  :max="pkg.maxPax || undefined"
                  inputmode="numeric"
                  :aria-invalid="guestError ? 'true' : undefined"
                  aria-describedby="q-guests-hint"
                />
                <button type="button" class="stepper__btn" aria-label="10 more guests" @click="stepGuests(10)">
                  <UiIcon name="plus" :size="18" />
                </button>
              </div>
              <p v-if="guestError" id="q-guests-hint" class="cf-field__error" role="alert">{{ guestError }}</p>
              <p v-else id="q-guests-hint" class="cf-field__hint">{{ paxText }}</p>
            </div>

            <div v-if="pkg.waitersAvailable || pkg.venueAvailable" class="quote__addons">
              <label v-if="pkg.waitersAvailable" class="toggle">
                <input v-model="form.wantsWaiters" type="checkbox" />
                <span>Add waiter service <small>{{ pkg.waiterQuantity || 0 }} × {{ formatRM(pkg.waiterFee || 0) }}</small></span>
              </label>
              <label v-if="pkg.venueAvailable" class="toggle">
                <input v-model="form.wantsVenue" type="checkbox" />
                <span>Add venue <small>{{ formatRM(pkg.venueFee || 0) }}</small></span>
              </label>
              <div v-if="form.wantsVenue && venues.length" class="venues" role="radiogroup" aria-label="Venue">
                <label v-for="venue in venues" :key="venue.name" :class="['venue', { 'is-on': form.selectedVenue === venue.name }]">
                  <input v-model="form.selectedVenue" type="radio" :value="venue.name" />
                  <span>
                    <strong>{{ venue.name }}</strong>
                    <small v-if="venue.location">{{ venue.location }}</small>
                  </span>
                </label>
                <p v-if="errors.venue" class="cf-field__error" role="alert">{{ errors.venue }}</p>
              </div>
            </div>

            <UiTextarea
              id="q-remark"
              v-model="form.remark"
              label="Remarks (optional)"
              rows="3"
              maxlength="1000"
              placeholder="Dietary needs, setup time, theme…"
            />

            <div class="estimate" aria-live="polite">
              <div class="estimate__row">
                <span>{{ subtotalLabel }}</span>
                <span>{{ formatRM(estimate.packageSubtotal) }}</span>
              </div>
              <div v-if="estimate.waiterTotal" class="estimate__row">
                <span>Waiter service</span>
                <span>{{ formatRM(estimate.waiterTotal) }}</span>
              </div>
              <div v-if="estimate.venueTotal" class="estimate__row">
                <span>Venue</span>
                <span>{{ formatRM(estimate.venueTotal) }}</span>
              </div>
              <div class="estimate__row estimate__row--total">
                <span>Estimated total</span>
                <strong>{{ formatRM(estimate.total) }}</strong>
              </div>
              <p v-if="estimate.discountApplied" class="estimate__note">Group discount included.</p>
            </div>

            <p v-if="submitError" class="cf-alert cf-alert--error" role="alert">{{ submitError }}</p>
            <p v-if="isStaff" class="cf-alert cf-alert--info">Sign in with a customer account to request quotes.</p>

            <UiButton type="submit" size="lg" block :loading="submitting" :disabled="isStaff">
              {{ isSignedIn ? 'Request quote' : 'Sign in to request quote' }}
            </UiButton>
            <p class="quote__fine">The estimate uses this package's listed prices. Delivery and service fees are shown when you pay.</p>
          </form>
        </aside>
      </div>
    </div>
  </div>
</template>

<script>
import { assetUrl, menuAPI, availabilityAPI } from '@/services/api'
import { dateIssue, closedDays } from '@/utils/availability.js'
import { useAuthStore } from '@/stores/auth'
import { useQuotationsStore } from '@/stores/quotations'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatRM } from '@/utils/format.js'
import { estimateQuote, isLumpSumPackage, paxLimitError } from '@/utils/pricing.js'
import { clearQuoteDraft, loadQuoteDraft, saveQuoteDraft } from '@/utils/quoteDraft.js'
import { buildQuotationRequest } from '@/utils/quoteRequest.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const todayString = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const limitOf = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback)
const FOOD_KEYS = ['rice', 'mains', 'sides', 'drinks', 'desserts']

export default {
  name: 'PackagePage',
  components: { UiAvatar, UiBadge, UiButton, UiEmptyState, UiIcon, UiInput, UiSkeleton, UiTextarea },
  setup() {
    return { authStore: useAuthStore(), quotationsStore: useQuotationsStore(), toastStore: useToastStore() }
  },
  data() {
    return {
      pkg: null,
      state: 'loading',
      imageFailed: false,
      today: todayString(),
      // The caterer's earliest bookable day and closed or full days (null while loading)
      calendar: null,
      form: this.emptyForm(1),
      attempted: false,
      submitting: false,
      submitError: ''
    }
  },
  computed: {
    packageId() {
      return this.$route.params.id
    },
    isSignedIn() {
      return this.authStore.isAuthenticated
    },
    isStaff() {
      return this.isSignedIn && !this.authStore.isCustomer
    },
    imageSrc() {
      return assetUrl(this.pkg?.image)
    },
    catererId() {
      return this.pkg?.providerId?._id || ''
    },
    catererName() {
      return this.pkg?.providerId?.businessName || 'Caterer'
    },
    catererLogo() {
      return assetUrl(this.pkg?.providerId?.logo)
    },
    firstBookableDay() {
      const earliest = this.calendar?.earliestDate
      return earliest && earliest > this.today ? earliest : this.today
    },
    // Shown as soon as a date is picked, so nobody fills in the whole form for a day that is taken
    dateProblem() {
      if (!this.form.eventDate || this.form.eventDate < this.today) return ''
      return dateIssue(this.form.eventDate, this.calendar, this.catererName)
    },
    closedSoon() {
      return closedDays(this.calendar, 5)
    },
    lumpSum() {
      return isLumpSumPackage(this.pkg)
    },
    paxText() {
      const min = Number(this.pkg?.minPax) || 0
      const max = Number(this.pkg?.maxPax) || 0
      if (this.lumpSum && min) return `Covers up to ${min} guests${max ? ` (max ${max})` : ''}`
      if (min && max) return `For ${min}–${max} guests`
      if (min) return `From ${min} guests`
      if (max) return `Up to ${max} guests`
      return 'Any group size'
    },
    discountText() {
      const pkg = this.pkg
      if (!pkg) return ''
      if (this.lumpSum && Number(pkg.discountedPrice) > 0 && Number(pkg.minPax) > 0) {
        return `${pkg.minPax} guests included, each extra guest ${formatRM(pkg.discountedPrice)}`
      }
      if (!this.lumpSum && pkg.discountEnabled && Number(pkg.discountMinPax) > 0 && Number(pkg.discountedPrice) >= 0) {
        return `Group discount: from guest ${pkg.discountMinPax}, ${formatRM(pkg.discountedPrice)} per guest`
      }
      return ''
    },
    limits() {
      return {
        rice: 2,
        mains: limitOf(this.pkg?.mainDishLimit, 8),
        sides: limitOf(this.pkg?.sideDishLimit, 5),
        drinks: limitOf(this.pkg?.beverageLimit, 3),
        desserts: limitOf(this.pkg?.dessertLimit, 3)
      }
    },
    foodGroups() {
      const foods = this.pkg?.foods || []
      const byCategory = category => foods.filter(food => food.category === category)
      return [
        { key: 'rice', title: 'Rice', limit: this.limits.rice, items: byCategory('rice') },
        { key: 'mains', title: 'Main dishes', limit: this.limits.mains, items: byCategory('main') },
        { key: 'sides', title: 'Side dishes', limit: this.limits.sides, items: byCategory('side') },
        { key: 'drinks', title: 'Drinks', limit: this.limits.drinks, items: byCategory('drink') },
        { key: 'desserts', title: 'Desserts', limit: this.limits.desserts, items: byCategory('dessert') }
      ]
    },
    venues() {
      return Array.isArray(this.pkg?.venues) ? this.pkg.venues.filter(venue => venue && venue.name) : []
    },
    estimate() {
      const guests = Number.isInteger(this.form.guests) && this.form.guests > 0 ? this.form.guests : 0
      return estimateQuote(this.pkg, { guests, wantsWaiters: this.form.wantsWaiters, wantsVenue: this.form.wantsVenue })
    },
    subtotalLabel() {
      if (this.lumpSum) return 'Package price'
      return `${Number(this.form.guests) || 0} guests`
    },
    guestError() {
      if (!this.pkg) return ''
      const error = paxLimitError(this.pkg, this.form.guests)
      // Only nag about an empty box after the first submit attempt.
      if (error === 'Please enter number of guests.' && !this.attempted) return ''
      return error || ''
    },
    errors() {
      if (!this.attempted) return {}
      const errors = {}
      if (!this.form.eventDate) errors.eventDate = 'Choose your event date.'
      else if (this.form.eventDate < this.today) errors.eventDate = 'Event date cannot be in the past.'
      else if (this.dateProblem) errors.eventDate = this.dateProblem
      if (!this.form.eventTime) errors.eventTime = 'Choose a time.'
      if (!this.form.location) errors.location = 'Enter where the event will be.'
      if (this.form.wantsVenue && this.venues.length && !this.form.selectedVenue) {
        errors.venue = 'Please select a specific venue from the options.'
      }
      return errors
    }
  },
  watch: {
    packageId(id) {
      if (id) this.load()
    },
    'form.wantsVenue'(wanted) {
      if (!wanted) this.form.selectedVenue = null
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    formatRM,
    assetUrl,
    emptyForm(guests) {
      return {
        guests,
        eventDate: '',
        eventTime: '12:00',
        location: '',
        wantsWaiters: false,
        wantsVenue: false,
        selectedVenue: null,
        remark: '',
        rice: [],
        mains: [],
        sides: [],
        drinks: [],
        desserts: []
      }
    },
    async load() {
      this.state = 'loading'
      this.imageFailed = false
      try {
        const { data } = await menuAPI.getPackageById(this.packageId)
        this.pkg = data
        this.restoreForm()
        this.state = 'ready'
        this.loadCalendar()
        document.title = `${data.name} · CaterFlow`
      } catch (error) {
        const status = error.response?.status
        this.state = status === 404 || status === 400 ? 'missing' : 'error'
      }
    },
    async loadCalendar() {
      this.calendar = null
      if (!this.catererId) return
      try {
        const { data } = await availabilityAPI.forCaterer(this.catererId)
        this.calendar = data
      } catch {
        // Without the calendar the form still works; the server checks the date when the request is sent
      }
    },
    // Defaults, then a saved draft (from before signing in), then the search values.
    restoreForm() {
      const form = this.emptyForm(Number(this.pkg.minPax) || 1)
      const draft = loadQuoteDraft(this.packageId)
      if (draft) {
        for (const key of Object.keys(form)) {
          if (draft[key] === undefined || draft[key] === null) continue
          if (FOOD_KEYS.includes(key)) {
            if (Array.isArray(draft[key])) form[key] = draft[key].filter(item => typeof item === 'string')
          } else if (typeof draft[key] === typeof form[key] || form[key] === null) {
            form[key] = draft[key]
          }
        }
      }
      const query = this.$route.query
      if (typeof query.date === 'string' && query.date >= this.today) form.eventDate = query.date
      if (typeof query.location === 'string' && query.location.trim()) form.location = query.location.trim().slice(0, 300)
      const guests = Number(query.guests)
      if (Number.isInteger(guests) && guests > 0) form.guests = guests
      // Drop any dish that is no longer offered, and keep within the limits.
      for (const group of this.foodGroups) {
        const names = group.items.map(item => item.name)
        form[group.key] = form[group.key].filter(name => names.includes(name)).slice(0, group.limit)
      }
      this.form = form
    },
    isPicked(key, name) {
      return this.form[key].includes(name)
    },
    toggleFood(group, name) {
      const list = this.form[group.key]
      if (list.includes(name)) {
        this.form[group.key] = list.filter(item => item !== name)
      } else if (list.length < group.limit) {
        this.form[group.key] = [...list, name]
      }
    },
    stepGuests(delta) {
      const current = Number.isInteger(this.form.guests) ? this.form.guests : 0
      const max = Number(this.pkg.maxPax) || Infinity
      this.form.guests = Math.min(max, Math.max(1, current + delta))
    },
    async requestQuote() {
      this.attempted = true
      this.submitError = ''
      const guestProblem = paxLimitError(this.pkg, this.form.guests)
      if (guestProblem || Object.keys(this.errors).length) {
        this.$nextTick(() => document.querySelector('.quote [aria-invalid="true"], .quote [role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
        return
      }

      if (!this.isSignedIn) {
        saveQuoteDraft(this.packageId, this.form)
        this.$router.push({ path: '/login', query: { redirect: `/packages/${this.packageId}` } })
        return
      }
      if (this.isStaff) return

      await this.sendRequest()
    },
    async sendRequest(confirmDuplicate = false) {
      this.submitting = true
      try {
        const request = buildQuotationRequest(this.pkg, this.form, this.authStore.user)
        await this.quotationsStore.submitQuotation(confirmDuplicate ? { ...request, confirmDuplicate } : request)
        clearQuoteDraft(this.packageId)
        this.toastStore.show('Quote request sent — the caterer usually replies within 24 hours')
        this.$router.push('/quotations')
      } catch (error) {
        const data = error.response?.data
        this.submitting = false
        // An open request for the same package and day: ask before sending a second one
        if (data?.code === 'duplicate-request') {
          const again = await useConfirmStore().ask({
            title: 'You already asked for this quote',
            message: `${data.message} Send another request anyway, for example for a second event that day?`,
            confirmLabel: 'Send another',
            cancelLabel: 'Not now'
          })
          if (again) return this.sendRequest(true)
          this.submitError = data.message
          return
        }
        this.submitError = data?.message || 'We couldn\'t send your request. Please try again.'
      } finally {
        this.submitting = false
      }
    }
  },
  beforeUnmount() {
    document.title = 'CaterFlow — Find caterers for every event'
  }
}
</script>

<style scoped>
.crumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 20px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.crumbs a:hover {
  color: var(--cf-green-700);
}

.pkg-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  align-items: start;
  gap: 40px;
}

.pkg-media {
  position: relative;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  border-radius: var(--cf-radius-lg);
  background: var(--cf-surface);
}

.pkg-media img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pkg-media__fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  background: linear-gradient(135deg, #fef3c7, #fffbeb);
  color: var(--cf-warning);
}

.pkg-head {
  padding: 24px 0;
  border-bottom: 1px solid var(--cf-border-soft);
}

.pkg-caterer {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.pkg-caterer:hover span {
  text-decoration: underline;
}

.pkg-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin-top: 8px;
  color: var(--cf-muted);
}

.pkg-price strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-2xl);
  font-weight: 800;
}

.pkg-facts {
  display: grid;
  gap: 6px;
  margin-top: 12px;
  list-style: none;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.pkg-facts li {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pkg-facts :deep(.ui-icon) {
  color: var(--cf-green-600);
}

.pkg-description {
  margin-top: 14px;
  color: var(--cf-text);
  white-space: pre-line;
}

.pkg-section {
  padding: 24px 0;
  border-bottom: 1px solid var(--cf-border-soft);
}

.pkg-section:last-child {
  border-bottom: none;
}

.pkg-section__head {
  margin-bottom: 16px;
}

.pkg-section__head p {
  margin-top: 2px;
}

.included {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  list-style: none;
}

.included li {
  padding: 8px 14px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
}

.addons-info {
  display: grid;
  gap: 6px;
  margin-top: 14px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.addons-info p {
  display: flex;
  align-items: center;
  gap: 8px;
}

.food-group + .food-group {
  margin-top: 24px;
}

.food-group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.food-group__head h3 {
  font-size: var(--cf-text-md);
  font-weight: 700;
}

.food-group__count {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
}

.food-group__count.is-full {
  color: var(--cf-green-700);
}

.food-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 10px;
}

.food {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 8px 36px 8px 8px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  background: var(--cf-white);
  color: var(--cf-ink);
  font-family: var(--cf-font);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.food:hover:not(:disabled) {
  border-color: var(--cf-green-600);
}

.food.is-on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.food:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.food:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.food__img {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  overflow: hidden;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  color: var(--cf-muted);
}

.food__img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.food__check {
  position: absolute;
  top: 50%;
  right: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 2px solid var(--cf-border);
  border-radius: 50%;
  color: transparent;
  transform: translateY(-50%);
}

.food.is-on .food__check {
  border-color: var(--cf-green-600);
  background: var(--cf-green-600);
  color: var(--cf-white);
}

.pkg-panel {
  position: sticky;
  top: 92px;
}

.quote {
  display: grid;
  gap: 16px;
  padding: 24px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-md);
}

.quote > p.cf-muted {
  margin-top: -12px;
}

.quote__row {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 12px;
}

.quote__closed {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: -6px 0 0;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.quote__closed .ui-icon {
  flex-shrink: 0;
  margin-top: 1px;
}

.stepper {
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  gap: 8px;
}

.stepper__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 44px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-ink);
  cursor: pointer;
}

.stepper__btn:hover {
  border-color: var(--cf-green-600);
  color: var(--cf-green-700);
}

.stepper__btn:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.stepper__input {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  color: var(--cf-ink);
  font-family: var(--cf-font);
  font-size: var(--cf-text-md);
  font-weight: 700;
  text-align: center;
}

.stepper__input[aria-invalid='true'] {
  border-color: var(--cf-danger);
}

.stepper__input:focus {
  outline: none;
  border-color: var(--cf-green-600);
  box-shadow: var(--cf-focus);
}

.quote__addons {
  display: grid;
  gap: 10px;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.toggle input,
.venue input {
  width: 18px;
  height: 18px;
  accent-color: var(--cf-green-600);
}

.toggle small,
.venue small {
  display: block;
  color: var(--cf-muted);
  font-weight: 500;
}

.venues {
  display: grid;
  gap: 8px;
}

.venue {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  font-size: var(--cf-text-sm);
  cursor: pointer;
}

.venue.is-on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.estimate {
  display: grid;
  gap: 8px;
  padding: 16px;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
  font-size: var(--cf-text-sm);
}

.estimate__row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--cf-text);
}

.estimate__row--total {
  padding-top: 8px;
  border-top: 1px dashed var(--cf-border);
  color: var(--cf-ink);
  font-weight: 700;
}

.estimate__row--total strong {
  font-size: var(--cf-text-lg);
}

.estimate__note {
  color: var(--cf-green-700);
  font-size: var(--cf-text-xs);
  font-weight: 600;
}

.quote__fine {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  text-align: center;
}

@media (max-width: 1024px) {
  .pkg-layout {
    grid-template-columns: 1fr;
  }

  .pkg-panel {
    position: static;
  }
}

@media (max-width: 480px) {
  .quote {
    padding: 18px;
  }

  .quote__row {
    grid-template-columns: 1fr;
  }

  .food-grid {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
