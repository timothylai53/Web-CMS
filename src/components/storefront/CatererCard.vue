<template>
  <RouterLink :to="{ path: `/caterers/${caterer._id}`, query }" class="caterer-card">
    <div class="caterer-card__media">
      <img
        v-if="bannerSrc && !bannerFailed"
        :src="bannerSrc"
        :alt="`${caterer.businessName} food`"
        loading="lazy"
        @error="bannerFailed = true"
      />
      <div v-else class="caterer-card__placeholder" aria-hidden="true">
        <span>{{ letters }}</span>
      </div>
      <UiBadge v-if="caterer.rating === null || caterer.rating === undefined" tone="green" class="caterer-card__tag">New on CaterFlow</UiBadge>
    </div>
    <div class="caterer-card__body">
      <UiAvatar
        class="caterer-card__logo"
        :src="logoSrc"
        :name="caterer.businessName"
        :alt="`${caterer.businessName} logo`"
        :size="52"
        shape="rounded"
      />
      <div class="caterer-card__heading">
        <h3 class="caterer-card__name">{{ caterer.businessName }}</h3>
        <UiRating :value="caterer.rating" :count="caterer.reviewCount || null" />
      </div>
      <p class="caterer-card__area">
        <UiIcon name="map-pin" :size="16" />
        <span>{{ caterer.area || 'Malaysia' }}</span>
      </p>
      <div class="caterer-card__footer">
        <p v-if="hasPrice" class="caterer-card__price">
          from <strong>{{ formatRM(caterer.minPricePerPax) }}</strong> / pax
        </p>
        <p v-else class="caterer-card__price caterer-card__price--muted">Packages coming soon</p>
        <span v-if="caterer.packageCount" class="caterer-card__count">
          {{ caterer.packageCount }} package{{ caterer.packageCount === 1 ? '' : 's' }}
        </span>
      </div>
    </div>
  </RouterLink>
</template>

<script>
import { assetUrl } from '@/services/api'
import { formatRM, initials } from '@/utils/format.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiRating from '@/components/ui/UiRating.vue'

export default {
  name: 'CatererCard',
  components: { UiAvatar, UiBadge, UiIcon, UiRating },
  props: {
    caterer: { type: Object, required: true },
    // The customer's search (date, guests, area), passed on to the quote form
    query: { type: Object, default: () => ({}) }
  },
  data() {
    return { bannerFailed: false }
  },
  computed: {
    bannerSrc() {
      return assetUrl(this.caterer.banner)
    },
    logoSrc() {
      return assetUrl(this.caterer.logo)
    },
    letters() {
      return initials(this.caterer.businessName)
    },
    hasPrice() {
      return this.caterer.minPricePerPax !== null && this.caterer.minPricePerPax !== undefined
    }
  },
  methods: {
    formatRM
  }
}
</script>

<style scoped>
.caterer-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-sm);
  transition: box-shadow 0.2s var(--cf-ease), transform 0.2s var(--cf-ease), border-color 0.2s var(--cf-ease);
}

.caterer-card:hover {
  border-color: #bbf7d0;
  box-shadow: var(--cf-shadow-md);
  transform: translateY(-2px);
}

.caterer-card:focus-visible {
  box-shadow: var(--cf-focus);
}

.caterer-card__media {
  position: relative;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  background: var(--cf-green-50);
}

.caterer-card__media img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.caterer-card__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, var(--cf-green-100), var(--cf-green-50));
  color: var(--cf-green-700);
  font-size: 40px;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.caterer-card__tag {
  position: absolute;
  top: 12px;
  left: 12px;
  box-shadow: var(--cf-shadow-sm);
}

.caterer-card__body {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  padding: 34px 18px 18px;
}

.caterer-card__logo {
  position: absolute;
  top: -26px;
  left: 18px;
  border: 3px solid var(--cf-white);
  box-shadow: var(--cf-shadow-sm);
}

.caterer-card__heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.caterer-card__name {
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
  font-weight: 700;
  line-height: 1.3;
}

.caterer-card__area {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.caterer-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--cf-border-soft);
}

.caterer-card__price {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.caterer-card__price strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
}

.caterer-card__price--muted {
  color: var(--cf-muted);
  font-style: italic;
}

.caterer-card__count {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 600;
  white-space: nowrap;
}
</style>
