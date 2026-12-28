<!--
  Provider reviews: the seller's average rating and the reviews customers left after completed orders.
-->
<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Reviews</h1>
        <p class="pp-sub">What customers said after their events. Reviews show on your shop page.</p>
      </div>
      <div v-if="shop" class="pp-actions">
        <UiButton variant="secondary" :to="`/caterers/${providerId}`"><UiIcon name="store" :size="16" /> See them on my shop</UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="state === 'error'"
      icon="alert"
      tone="error"
      title="We couldn't load your reviews"
      message="Check your connection and try again."
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <UiEmptyState
      v-else-if="state === 'hidden'"
      icon="store"
      title="Your shop isn't public yet"
      message="Customers can review you once CaterFlow approves your shop and they complete an order with you."
    >
      <UiButton variant="secondary" to="/provider/profile">Finish your shop profile</UiButton>
    </UiEmptyState>

    <div v-else-if="state === 'loading'" class="rev__loading">
      <UiSkeleton height="120px" />
      <UiSkeleton height="96px" />
      <UiSkeleton height="96px" />
    </div>

    <UiEmptyState
      v-else-if="reviewCount === 0"
      icon="star"
      title="No reviews yet"
      message="Customers can leave a review after you mark their order as completed. Finished an event? Complete it in Orders so the customer can review it."
    >
      <UiButton variant="secondary" to="/provider/orders?tab=active">Go to orders</UiButton>
    </UiEmptyState>

    <template v-else>
      <UiCard class="rev__summary">
        <div class="rev__score">
          <span class="rev__number">{{ Number(shop.rating || 0).toFixed(1) }}</span>
          <span class="rev__stars" :aria-label="`Rated ${Number(shop.rating || 0).toFixed(1)} out of 5`">
            <span v-for="n in 5" :key="n" :class="{ 'is-on': n <= Math.round(shop.rating || 0) }" aria-hidden="true">★</span>
          </span>
        </div>
        <div class="rev__facts">
          <strong>{{ reviewCount }} {{ reviewCount === 1 ? 'review' : 'reviews' }}</strong>
          <span class="pp-muted">Average of every review on your shop. Each review comes from a completed order.</span>
        </div>
      </UiCard>

      <section class="rev__list">
        <h2 class="pp-section-title">Latest reviews</h2>
        <ReviewList :caterer-id="providerId" />
      </section>
    </template>
  </div>
</template>

<script>
import { catererAPI } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import ReviewList from '@/components/storefront/ReviewList.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

export default {
  name: 'ProviderReviews',
  components: { ReviewList, UiButton, UiCard, UiEmptyState, UiIcon, UiSkeleton },
  data() {
    return { shop: null, state: 'loading', loading: false }
  },
  computed: {
    providerId() {
      return String(useAuthStore().user?.id || '')
    },
    reviewCount() {
      return Number(this.shop?.reviewCount) || 0
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    async load() {
      if (!this.providerId) {
        this.state = 'error'
        return
      }
      this.loading = true
      if (!this.shop) this.state = 'loading'
      try {
        const { data } = await catererAPI.get(this.providerId)
        this.shop = data
        this.state = 'ready'
      } catch (error) {
        // The public API hides shops that aren't approved (or are deactivated)
        this.state = error?.response?.status === 404 ? 'hidden' : 'error'
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.rev__loading {
  display: grid;
  gap: 16px;
  max-width: 880px;
}

.rev__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px 32px;
  max-width: 880px;
}

.rev__score {
  display: grid;
  justify-items: center;
  gap: 4px;
  min-width: 120px;
}

.rev__number {
  color: var(--cf-ink);
  font-size: 44px;
  font-weight: 800;
  line-height: 1;
}

.rev__stars {
  color: #e2e8f0;
  font-size: 20px;
  letter-spacing: 2px;
}

.rev__stars .is-on {
  color: #f59e0b;
}

.rev__facts {
  display: grid;
  flex: 1;
  gap: 4px;
  min-width: 220px;
  font-size: var(--cf-text-sm);
}

.rev__facts strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
}

.rev__list {
  max-width: 880px;
  margin-top: 28px;
}

@media (max-width: 480px) {
  .rev__summary {
    justify-content: center;
    text-align: center;
  }

  .rev__facts {
    min-width: 0;
  }
}
</style>
