<template>
  <RouterLink :to="{ path: `/packages/${pkg._id || pkg.id}`, query }" class="package-card">
    <div class="package-card__media">
      <img
        v-if="imageSrc && !imageFailed"
        :src="imageSrc"
        :alt="pkg.name"
        loading="lazy"
        @error="imageFailed = true"
      />
      <div v-else class="package-card__placeholder" aria-hidden="true">
        <UiIcon name="receipt" :size="32" />
      </div>
      <UiBadge v-if="lumpSum" tone="amber" class="package-card__tag">Fixed price set</UiBadge>
      <UiBadge v-else-if="hasDiscount" tone="green" class="package-card__tag">Group discount</UiBadge>
    </div>
    <div class="package-card__body">
      <p v-if="catererName && showCaterer" class="package-card__caterer">{{ catererName }}</p>
      <h3 class="package-card__name">{{ pkg.name }}</h3>
      <p class="package-card__pax">
        <UiIcon name="users" :size="16" />
        <span>{{ paxText }}</span>
      </p>
      <p class="package-card__price">
        <strong>{{ formatRM(pkg.price) }}</strong>
        <span v-if="!lumpSum"> / pax</span>
        <span v-else> total</span>
      </p>
    </div>
  </RouterLink>
</template>

<script>
import { assetUrl } from '@/services/api'
import { formatRM } from '@/utils/format.js'
import { isLumpSumPackage } from '@/utils/pricing.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiIcon from '@/components/ui/UiIcon.vue'

export default {
  name: 'PackageCard',
  components: { UiBadge, UiIcon },
  props: {
    // The customer's search (date, guests, area), passed on to the quote form
    query: { type: Object, default: () => ({}) },
    pkg: { type: Object, required: true },
    showCaterer: { type: Boolean, default: true }
  },
  data() {
    return { imageFailed: false }
  },
  computed: {
    imageSrc() {
      return assetUrl(this.pkg.image)
    },
    lumpSum() {
      return isLumpSumPackage(this.pkg)
    },
    hasDiscount() {
      return Boolean(this.pkg.discountEnabled) && Number(this.pkg.discountMinPax) > 0
    },
    catererName() {
      return this.pkg.providerId?.businessName || ''
    },
    paxText() {
      const min = Number(this.pkg.minPax) || 0
      const max = Number(this.pkg.maxPax) || 0
      if (this.lumpSum && min) return `Covers up to ${min} guests`
      if (min && max) return `${min}–${max} guests`
      if (min) return `From ${min} guests`
      if (max) return `Up to ${max} guests`
      return 'Any group size'
    }
  },
  methods: {
    formatRM
  }
}
</script>

<style scoped>
.package-card {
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

.package-card:hover {
  border-color: #bbf7d0;
  box-shadow: var(--cf-shadow-md);
  transform: translateY(-2px);
}

.package-card:focus-visible {
  box-shadow: var(--cf-focus);
}

.package-card__media {
  position: relative;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  background: var(--cf-surface);
}

.package-card__media img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.package-card__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #fef3c7, #fffbeb);
  color: var(--cf-warning);
}

.package-card__tag {
  position: absolute;
  top: 12px;
  left: 12px;
  box-shadow: var(--cf-shadow-sm);
}

.package-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px 18px;
}

.package-card__caterer {
  color: var(--cf-green-700);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.package-card__name {
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
  font-weight: 700;
  line-height: 1.35;
}

.package-card__pax {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.package-card__price {
  margin-top: auto;
  padding-top: 8px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.package-card__price strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
}
</style>
