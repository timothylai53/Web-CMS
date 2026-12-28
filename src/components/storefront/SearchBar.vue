<template>
  <form :class="['search', `search--${variant}`]" role="search" @submit.prevent="submit">
    <label class="search__field">
      <span class="search__label">Where</span>
      <span class="search__control">
        <UiIcon name="map-pin" :size="18" />
        <input v-model.trim="location" type="text" placeholder="City or area" autocomplete="address-level2" />
      </span>
    </label>
    <label class="search__field">
      <span class="search__label">When</span>
      <span class="search__control">
        <UiIcon name="calendar" :size="18" />
        <input v-model="date" type="date" :min="today" />
      </span>
    </label>
    <label class="search__field search__field--guests">
      <span class="search__label">Guests</span>
      <span class="search__control">
        <UiIcon name="users" :size="18" />
        <input v-model="guests" type="number" min="1" step="1" inputmode="numeric" placeholder="How many?" />
      </span>
    </label>
    <UiButton type="submit" :size="variant === 'hero' ? 'lg' : 'md'" class="search__submit">
      <UiIcon name="search" :size="18" />
      <span>Find caterers</span>
    </UiButton>
  </form>
</template>

<script>
import UiButton from '@/components/ui/UiButton.vue'
import UiIcon from '@/components/ui/UiIcon.vue'

const todayString = () => {
  const now = new Date()
  const pad = value => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export default {
  name: 'SearchBar',
  components: { UiButton, UiIcon },
  props: {
    initial: { type: Object, default: () => ({}) },
    variant: { type: String, default: 'hero' },
    // When false the parent handles the search event instead of navigating.
    navigate: { type: Boolean, default: true }
  },
  emits: ['search'],
  data() {
    return {
      location: this.initial.location || '',
      date: this.initial.date || '',
      guests: this.initial.guests || '',
      today: todayString()
    }
  },
  watch: {
    initial(value) {
      this.location = value.location || ''
      this.date = value.date || ''
      this.guests = value.guests || ''
    }
  },
  methods: {
    submit() {
      const guests = Number(this.guests)
      const criteria = {
        location: this.location,
        date: this.date && this.date >= this.today ? this.date : '',
        guests: Number.isInteger(guests) && guests > 0 ? String(guests) : ''
      }
      this.$emit('search', criteria)
      if (!this.navigate) return
      const query = Object.fromEntries(Object.entries(criteria).filter(([, value]) => value))
      this.$router.push({ path: '/caterers', query })
    }
  }
}
</script>

<style scoped>
.search {
  display: grid;
  grid-template-columns: 1.4fr 1fr 0.8fr auto;
  align-items: end;
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-lg);
}

.search--compact {
  box-shadow: var(--cf-shadow-sm);
  border-radius: var(--cf-radius);
}

.search__field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: var(--cf-radius-sm);
  cursor: text;
}

.search__field + .search__field {
  border-left: 1px solid var(--cf-border-soft);
}

.search__field:focus-within {
  background: var(--cf-surface);
}

.search__label {
  color: var(--cf-ink);
  font-size: var(--cf-text-xs);
  font-weight: 700;
}

.search__control {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--cf-muted);
}

.search__control input {
  width: 100%;
  min-width: 0;
  min-height: 32px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--cf-ink);
  font-family: var(--cf-font);
  font-size: var(--cf-text-md);
  outline: none;
}

.search__control input::placeholder {
  color: #94a3b8;
}

.search__control input:focus-visible {
  box-shadow: none;
}

.search__submit {
  align-self: stretch;
}

@media (max-width: 1024px) {
  .search {
    grid-template-columns: 1fr 1fr;
  }

  .search__field + .search__field {
    border-left: none;
  }

  .search__field {
    border: 1px solid var(--cf-border-soft);
  }

  .search__submit {
    grid-column: 1 / -1;
  }
}

@media (max-width: 480px) {
  .search {
    grid-template-columns: 1fr;
    gap: 8px;
  }
}
</style>
