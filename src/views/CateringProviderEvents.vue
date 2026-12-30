<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Events</h1>
        <p class="pp-sub">Confirmed bookings by event day. Pick a date to see who you're cooking for, or close it to new bookings.</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" to="/provider/orders">Go to orders</UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="work.error && !work.loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your events"
      :message="work.error"
    >
      <UiButton :loading="work.loading" @click="work.refresh()">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <div class="pp-stats">
        <div class="pp-stat">
          <p class="pp-stat__label">Today</p>
          <p class="pp-stat__value">{{ loaded ? todaysEventsCount : '–' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Next 7 days</p>
          <p class="pp-stat__value">{{ loaded ? upcomingEventsCount : '–' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">In {{ monthName }}</p>
          <p class="pp-stat__value">{{ loaded ? monthEventsCount : '–' }}</p>
        </div>
      </div>

      <div class="events">
        <UiCard class="cal">
          <div class="cal__head">
            <h2 class="cal__month" aria-live="polite">{{ currentMonthYear }}</h2>
            <div class="cal__nav">
              <UiButton size="sm" variant="ghost" @click="goToToday">Today</UiButton>
              <button type="button" class="cal__arrow" aria-label="Previous month" @click="previousMonth"><UiIcon name="chevron-left" :size="18" /></button>
              <button type="button" class="cal__arrow" aria-label="Next month" @click="nextMonth"><UiIcon name="chevron-right" :size="18" /></button>
            </div>
          </div>
          <div class="cal__grid" role="grid" :aria-label="`Events in ${currentMonthYear}`">
            <div v-for="day in daysOfWeek" :key="day" class="cal__weekday" aria-hidden="true">{{ day }}</div>
            <button
              v-for="(day, index) in calendarDays"
              :key="index"
              type="button"
              :class="['cal__day', {
                'cal__day--other': day.otherMonth,
                'cal__day--today': day.isToday,
                'cal__day--selected': isSelectedDate(day.date),
                'cal__day--busy': day.eventCount > 0,
                'cal__day--closed': day.closed
              }]"
              :aria-pressed="isSelectedDate(day.date) ? 'true' : 'false'"
              :aria-label="dayLabel(day)"
              @click="selectDate(day)"
            >
              <span class="cal__num">{{ day.day }}</span>
              <span v-if="day.eventCount" class="cal__dots" aria-hidden="true">
                <span v-for="n in Math.min(day.eventCount, 3)" :key="n" class="cal__dot"></span>
              </span>
            </button>
          </div>
          <p class="cal__legend pp-muted">
            <span class="cal__dot" aria-hidden="true"></span> Event booked
            <span class="cal__legend-today" aria-hidden="true"></span> Today
            <span class="cal__legend-closed" aria-hidden="true"></span> Closed
          </p>
        </UiCard>

        <div class="events__side">
          <section>
            <h2 class="pp-section-title">{{ selectedDateDisplay }}</h2>
            <div v-if="availabilityLoaded && !selectedIsPast" :class="['day-open', { 'day-open--closed': selectedIsClosed }]">
              <p class="day-open__text">
                <template v-if="selectedIsClosed">Closed. Customers can't request quotes for this day.</template>
                <template v-else-if="selectedIsFull">Fully booked ({{ eventsForSelectedDate.length }} of {{ availability.maxEventsPerDay }} events).</template>
                <template v-else>Open for new bookings.</template>
              </p>
              <UiButton size="sm" variant="secondary" :loading="savingDay" @click="toggleSelectedDay">
                {{ selectedIsClosed ? 'Open this day again' : 'Close this day' }}
              </UiButton>
            </div>
            <div v-if="!loaded" class="events__stack">
              <UiSkeleton v-for="n in 2" :key="n" height="140px" />
            </div>
            <UiCard v-else-if="!eventsForSelectedDate.length">
              <UiEmptyState icon="calendar" title="Nothing booked this day" message="Pick a day with a dot to see its events." />
            </UiCard>
            <div v-else class="events__stack">
              <UiCard v-for="event in eventsForSelectedDate" :key="event._id" class="ev">
                <div class="ev__top">
                  <div>
                    <p class="ev__name">{{ event.customerName || 'Customer' }}</p>
                    <p class="pp-muted ev__ref">{{ orderRef(event) }} · {{ event.packageName || 'Package removed' }}</p>
                  </div>
                  <UiBadge :tone="providerOrderStatus(event.status).tone">{{ providerOrderStatus(event.status).label }}</UiBadge>
                </div>
                <ul class="ev__facts">
                  <li><UiIcon name="clock" :size="15" /> {{ event.eventTime || 'Time not given' }}</li>
                  <li><UiIcon name="users" :size="15" /> {{ event.numberOfPax || '—' }} guests</li>
                  <li class="ev__wide"><UiIcon name="map-pin" :size="15" /> {{ event.location || 'Location not given' }}</li>
                </ul>
                <div class="ev__foot">
                  <UiButton size="sm" variant="secondary" @click="openDetails(event)">Details</UiButton>
                </div>
              </UiCard>
            </div>
          </section>

          <section>
            <h2 class="pp-section-title">Bookings per day</h2>
            <UiCard>
              <form class="limit" novalidate @submit.prevent="saveLimit">
                <UiInput
                  id="events-per-day"
                  v-model="limitInput"
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  label="Most events you can cater on one day"
                  placeholder="No limit"
                  :error="limitError"
                />
                <UiButton type="submit" variant="secondary" :loading="savingLimit">Save</UiButton>
              </form>
              <p class="pp-muted limit__note">
                When a day reaches this number, customers can't request it. Leave it empty for no limit.
                You also need {{ noticeText }} notice; change that in <router-link to="/provider/profile">Shop profile</router-link>.
              </p>
            </UiCard>
          </section>

          <section>
            <h2 class="pp-section-title">Coming up</h2>
            <UiCard :padding="false">
              <ul v-if="comingUp.length" class="soon">
                <li v-for="event in comingUp" :key="event._id">
                  <button type="button" class="soon__item" @click="jumpTo(event)">
                    <span class="soon__date">
                      <span class="soon__day">{{ dayOf(event.eventDate) }}</span>
                      <span class="soon__mon">{{ monthOf(event.eventDate) }}</span>
                    </span>
                    <span class="soon__text">
                      <span class="pp-strong">{{ event.customerName || 'Customer' }}</span>
                      <span class="pp-muted">{{ event.numberOfPax || '—' }} guests · {{ event.eventTime || 'time not given' }}</span>
                    </span>
                    <UiIcon name="chevron-right" :size="16" class="soon__chev" />
                  </button>
                </li>
              </ul>
              <p v-else-if="loaded" class="soon__empty pp-muted">No upcoming events. Confirmed orders appear here.</p>
              <div v-else class="soon__empty"><UiSkeleton height="48px" /></div>
            </UiCard>
          </section>
        </div>
      </div>
    </template>

    <UiModal :open="Boolean(selected)" :title="selected ? `${selected.customerName || 'Customer'} · ${formatDate(selected.eventDate)}` : ''" width="640px" @close="selectedId = ''">
      <template v-if="selected">
        <div class="ev__status">
          <UiBadge :tone="providerOrderStatus(selected.status).tone">{{ providerOrderStatus(selected.status).label }}</UiBadge>
          <UiBadge :tone="paymentStatus(selected.paymentStatus).tone">{{ paymentStatus(selected.paymentStatus).label }}</UiBadge>
          <span class="pp-muted">{{ orderRef(selected) }}</span>
        </div>
        <dl class="pp-details">
          <div><dt>Package</dt><dd>{{ selected.packageName || 'Package removed' }}</dd></div>
          <div><dt>Guests</dt><dd>{{ selected.numberOfPax || '—' }}</dd></div>
          <div><dt>Time</dt><dd>{{ selected.eventTime || 'Not given' }}</dd></div>
          <div><dt>Location</dt><dd>{{ selected.location || 'Not given' }}</dd></div>
          <div><dt>Phone</dt><dd>{{ selected.customerPhone || '—' }}</dd></div>
          <div><dt>Email</dt><dd>{{ selected.customerEmail || '—' }}</dd></div>
          <div><dt>Total</dt><dd>{{ formatRM(selected.totalAmount) }}</dd></div>
        </dl>
        <div v-if="dishes(selected).length" class="ev__block">
          <h3 class="ev__heading">Dishes</h3>
          <p class="ev__text">{{ dishes(selected).join(', ') }}</p>
        </div>
        <div v-if="selected.specialRequests" class="ev__block">
          <h3 class="ev__heading">Special requests</h3>
          <p class="ev__text">{{ selected.specialRequests }}</p>
        </div>
      </template>
      <template #footer>
        <UiButton variant="secondary" @click="selectedId = ''">Close</UiButton>
        <UiButton :to="`/provider/orders?tab=${orderTabFor(selected)}`">Manage in orders</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { useProviderWorkStore } from '@/stores/providerWork'
import { providerOrderStatus, upcomingEvents, matchesOrderTab } from '@/utils/providerWork.js'
import { paymentStatus } from '@/utils/statusLabels.js'
import { formatDate, formatRM } from '@/utils/format.js'
import { orderRef } from '@/utils/providerReports.js'
import { dayKeyOf } from '@/utils/availability.js'
import { availabilityAPI } from '@/services/api'
import { useToastStore } from '@/stores/toast'
import UiInput from '@/components/ui/UiInput.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

export default {
  name: 'CateringProviderEvents',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiModal, UiSkeleton },
  setup() {
    return { work: useProviderWorkStore() }
  },
  data() {
    return {
      currentDate: new Date(),
      selectedDate: new Date(),
      selectedId: '',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      availability: { blockedDates: [], maxEventsPerDay: null, leadTimeDays: 0 },
      availabilityLoaded: false,
      limitInput: '',
      limitError: '',
      savingDay: false,
      savingLimit: false
    }
  },
  computed: {
    loaded() {
      return this.work.loaded
    },
    // Events are confirmed bookings: new (unconfirmed) and cancelled orders stay off the calendar.
    allOrders() {
      return this.work.orders.filter(o => o.eventDate && o.status !== 'pending' && o.status !== 'cancelled')
    },
    todaysEventsCount() {
      const today = new Date()
      return this.allOrders.filter(o => sameDay(new Date(o.eventDate), today)).length
    },
    upcomingEventsCount() {
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const end = new Date(start)
      end.setDate(start.getDate() + 7)
      return this.allOrders.filter(o => {
        const d = new Date(o.eventDate)
        return d >= start && d < end
      }).length
    },
    monthEventsCount() {
      const y = this.currentDate.getFullYear()
      const m = this.currentDate.getMonth()
      return this.allOrders.filter(o => {
        const d = new Date(o.eventDate)
        return d.getFullYear() === y && d.getMonth() === m
      }).length
    },
    monthName() {
      return this.currentDate.toLocaleDateString('en-GB', { month: 'long' })
    },
    currentMonthYear() {
      return this.currentDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    },
    selectedDateDisplay() {
      const weekday = this.selectedDate.toLocaleDateString('en-GB', { weekday: 'long' })
      return `${weekday}, ${formatDate(this.selectedDate)}`
    },
    calendarDays() {
      const year = this.currentDate.getFullYear()
      const month = this.currentDate.getMonth()
      const startingDayOfWeek = new Date(year, month, 1).getDay()
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const days = []
      const countOn = date => this.allOrders.filter(o => sameDay(new Date(o.eventDate), date)).length
      const closed = new Set(this.availability.blockedDates)
      const push = (date, otherMonth) => days.push({
        day: date.getDate(), date, otherMonth, isToday: sameDay(date, new Date()), eventCount: countOn(date), closed: closed.has(dayKeyOf(date))
      })

      for (let i = startingDayOfWeek; i > 0; i--) push(new Date(year, month, 1 - i), true)
      for (let i = 1; i <= daysInMonth; i++) push(new Date(year, month, i), false)
      for (let i = 1; days.length < 42; i++) push(new Date(year, month + 1, i), true)
      return days
    },
    eventsForSelectedDate() {
      return this.allOrders
        .filter(o => sameDay(new Date(o.eventDate), this.selectedDate))
        .sort((a, b) => String(a.eventTime || '').localeCompare(String(b.eventTime || '')))
    },
    comingUp() {
      return upcomingEvents(this.work.orders, new Date(), 5)
    },
    selected() {
      return this.work.orders.find(o => o._id === this.selectedId) || null
    },
    selectedIsPast() {
      return dayKeyOf(this.selectedDate) < dayKeyOf(new Date())
    },
    selectedIsClosed() {
      return this.availability.blockedDates.includes(dayKeyOf(this.selectedDate))
    },
    selectedIsFull() {
      const max = this.availability.maxEventsPerDay
      return Boolean(max) && this.eventsForSelectedDate.length >= max
    },
    noticeText() {
      const days = this.availability.leadTimeDays
      return days === 1 ? "1 day's" : `${days} days'`
    }
  },
  mounted() {
    if (this.work.loaded) this.work.refresh()
    this.loadAvailability()
  },
  methods: {
    formatDate,
    formatRM,
    orderRef,
    paymentStatus,
    providerOrderStatus,
    isSelectedDate(date) {
      return sameDay(date, this.selectedDate)
    },
    dayLabel(day) {
      const events = day.eventCount ? `, ${day.eventCount} ${day.eventCount === 1 ? 'event' : 'events'}` : ''
      return `${formatDate(day.date)}${day.isToday ? ', today' : ''}${events}${day.closed ? ', closed' : ''}`
    },
    applyAvailability(data) {
      this.availability = {
        blockedDates: data.blockedDates || [],
        maxEventsPerDay: data.maxEventsPerDay ?? null,
        leadTimeDays: data.leadTimeDays ?? 0
      }
      this.limitInput = this.availability.maxEventsPerDay ? String(this.availability.maxEventsPerDay) : ''
      this.availabilityLoaded = true
    },
    async loadAvailability() {
      try {
        const { data } = await availabilityAPI.mine()
        this.applyAvailability(data)
      } catch (error) {
        console.error('Could not load availability:', error)
      }
    },
    async toggleSelectedDay() {
      const day = dayKeyOf(this.selectedDate)
      const closing = !this.selectedIsClosed
      const blockedDates = closing
        ? [...this.availability.blockedDates, day]
        : this.availability.blockedDates.filter(d => d !== day)
      this.savingDay = true
      try {
        const { data } = await availabilityAPI.save({ blockedDates })
        this.applyAvailability(data)
        useToastStore().show(closing ? `${formatDate(day)} is closed to new bookings.` : `${formatDate(day)} is open again.`)
      } catch (error) {
        useToastStore().show(error.response?.data?.message || "We couldn't save that. Please try again.", 'error')
      } finally {
        this.savingDay = false
      }
    },
    async saveLimit() {
      this.limitError = ''
      this.savingLimit = true
      try {
        const { data } = await availabilityAPI.save({ maxEventsPerDay: String(this.limitInput).trim() === '' ? null : Number(this.limitInput) })
        this.applyAvailability(data)
        useToastStore().show(data.maxEventsPerDay ? `Up to ${data.maxEventsPerDay} events a day.` : 'No daily limit.')
      } catch (error) {
        this.limitError = error.response?.data?.message || "We couldn't save that. Please try again."
      } finally {
        this.savingLimit = false
      }
    },
    previousMonth() {
      this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() - 1, 1)
    },
    nextMonth() {
      this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() + 1, 1)
    },
    goToToday() {
      const today = new Date()
      this.currentDate = new Date(today.getFullYear(), today.getMonth(), 1)
      this.selectedDate = today
    },
    selectDate(day) {
      this.selectedDate = day.date
      if (day.otherMonth) this.currentDate = new Date(day.date.getFullYear(), day.date.getMonth(), 1)
    },
    jumpTo(event) {
      const date = new Date(event.eventDate)
      this.selectedDate = date
      this.currentDate = new Date(date.getFullYear(), date.getMonth(), 1)
    },
    openDetails(event) {
      this.selectedId = event._id
    },
    dayOf(value) {
      return new Date(value).getDate()
    },
    monthOf(value) {
      return MONTHS[new Date(value).getMonth()]
    },
    dishes(order) {
      return [...(order.selectedFoods || []), ...(order.selectedDrinks || []), ...(order.selectedCakes || [])].filter(Boolean)
    },
    orderTabFor(order) {
      if (!order) return 'all'
      return ['payment', 'active', 'completed'].find(tab => matchesOrderTab(order, tab)) || 'all'
    }
  }
}
</script>

<style scoped>
.events {
  display: grid;
  gap: 20px;
  align-items: start;
}

.events__side {
  display: grid;
  gap: 24px;
}

.events__stack {
  display: grid;
  gap: 12px;
}

/* Calendar */
.cal__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.cal__month {
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
  font-weight: 700;
}

.cal__nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cal__arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-ink);
  cursor: pointer;
}

.cal__arrow:hover {
  background: var(--cf-surface);
}

.cal__grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.cal__weekday {
  padding: 6px 0;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  text-align: center;
  text-transform: uppercase;
}

.cal__day {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  aspect-ratio: 1 / 1;
  min-height: 40px;
  border: 1px solid transparent;
  border-radius: var(--cf-radius-sm);
  background: none;
  color: var(--cf-ink);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.cal__day:hover {
  background: var(--cf-surface);
}

.cal__day--other {
  color: var(--cf-muted);
  opacity: 0.55;
}

.cal__day--busy {
  background: var(--cf-green-50);
}

.cal__day--today {
  border-color: var(--cf-green-600);
}

.cal__day--selected,
.cal__day--selected:hover {
  background: var(--cf-green-600);
  color: var(--cf-white);
  opacity: 1;
}

.cal__day--selected .cal__dot {
  background: var(--cf-white);
}

.cal__arrow:focus-visible,
.cal__day:focus-visible,
.soon__item:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.cal__dots {
  display: flex;
  gap: 3px;
}

.cal__dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--cf-green-600);
}

.cal__legend {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  font-size: var(--cf-text-xs);
}

.cal__legend-today {
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-left: 10px;
  border: 1px solid var(--cf-green-600);
  border-radius: 3px;
}

/* Days closed to new bookings */
.cal__day--closed:not(.cal__day--selected) {
  background: repeating-linear-gradient(135deg, #f1f5f9 0 6px, #e2e8f0 6px 8px);
  color: var(--cf-muted);
}

.cal__legend-closed {
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-left: 10px;
  border-radius: 3px;
  background: repeating-linear-gradient(135deg, #f1f5f9 0 3px, #cbd5e1 3px 4px);
}

.day-open {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-bottom: 12px;
  padding: 10px 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  background: var(--cf-white);
}

.day-open--closed {
  border-color: #cbd5e1;
  background: #f1f5f9;
}

.day-open__text {
  margin: 0;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.limit {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.limit > :first-child {
  flex: 1;
}

.limit__note {
  margin: 10px 0 0;
  font-size: var(--cf-text-xs);
}

/* Event cards */
.ev {
  display: grid;
  gap: 12px;
}

.ev__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ev__name {
  color: var(--cf-ink);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.ev__ref {
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.ev__facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  margin: 0;
  padding: 0;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  list-style: none;
}

.ev__facts li {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  overflow-wrap: anywhere;
}

.ev__facts :deep(svg) {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--cf-muted);
}

.ev__wide {
  grid-column: 1 / -1;
}

.ev__foot {
  display: flex;
  justify-content: flex-end;
}

.ev__status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.ev__block {
  margin-top: 18px;
}

.ev__heading {
  margin-bottom: 6px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.ev__text {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

/* Coming up */
.soon {
  margin: 0;
  padding: 0;
  list-style: none;
}

.soon li + li {
  border-top: 1px solid var(--cf-border-soft);
}

.soon__item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.soon__item:hover {
  background: var(--cf-surface);
}

.soon__date {
  display: grid;
  flex-shrink: 0;
  width: 44px;
  padding: 4px 0;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
  text-align: center;
}

.soon__day {
  font-size: var(--cf-text-lg);
  font-weight: 800;
  line-height: 1.1;
}

.soon__mon {
  font-size: var(--cf-text-xs);
  font-weight: 700;
  text-transform: uppercase;
}

.soon__text {
  display: grid;
  flex: 1;
  min-width: 0;
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.soon__chev {
  color: var(--cf-muted);
}

.soon__empty {
  padding: 16px;
  font-size: var(--cf-text-sm);
}

@media (min-width: 1024px) {
  .events {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  }
}

@media (max-width: 480px) {
  .cal__day {
    min-height: 0;
    font-size: var(--cf-text-xs);
  }

  .ev__facts {
    grid-template-columns: 1fr;
  }
}
</style>
