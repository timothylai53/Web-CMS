<template>
  <div class="reviews">
    <div v-if="state === 'loading' && !reviews.length" class="reviews__list">
      <div v-for="n in 3" :key="n" class="review">
        <UiSkeleton height="14px" width="30%" />
        <UiSkeleton height="14px" width="90%" style="margin-top:12px" />
        <UiSkeleton height="14px" width="70%" style="margin-top:8px" />
      </div>
    </div>
    <UiEmptyState
      v-else-if="state === 'error' && !reviews.length"
      icon="x"
      tone="error"
      title="We couldn't load reviews"
      message="Check your connection and try again."
    >
      <UiButton @click="load(1)">Retry</UiButton>
    </UiEmptyState>
    <UiEmptyState
      v-else-if="state === 'ready' && !reviews.length"
      icon="star"
      title="No reviews yet"
      message="Reviews appear here after customers complete an order with this caterer."
    />
    <template v-else>
      <ul class="reviews__list">
        <li v-for="review in reviews" :key="review._id" class="review">
          <div class="review__head">
            <UiAvatar :name="review.customerName" :size="40" />
            <div>
              <p class="review__name">{{ review.customerName || 'Customer' }}</p>
              <p class="review__date">{{ formatDate(review.createdAt) }}</p>
            </div>
            <span class="review__stars" :aria-label="`${review.rating} out of 5 stars`">
              <span v-for="n in 5" :key="n" :class="{ 'is-on': n <= review.rating }" aria-hidden="true">★</span>
            </span>
          </div>
          <p v-if="review.comment" class="review__comment">{{ review.comment }}</p>
        </li>
      </ul>
      <div v-if="page < totalPages" class="reviews__more">
        <UiButton variant="secondary" :loading="state === 'loading'" @click="load(page + 1)">
          Load more reviews
        </UiButton>
      </div>
      <p v-if="state === 'error'" class="cf-alert cf-alert--error reviews__error" role="alert">
        Couldn't load more reviews. Please try again.
      </p>
    </template>
  </div>
</template>

<script>
import { catererAPI } from '@/services/api'
import { formatDate } from '@/utils/format.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

export default {
  name: 'ReviewList',
  components: { UiAvatar, UiButton, UiEmptyState, UiSkeleton },
  props: {
    catererId: { type: String, required: true }
  },
  data() {
    return { reviews: [], page: 0, totalPages: 0, state: 'loading' }
  },
  watch: {
    catererId() {
      this.reviews = []
      this.load(1)
    }
  },
  mounted() {
    this.load(1)
  },
  methods: {
    formatDate,
    async load(page) {
      this.state = 'loading'
      try {
        const { data } = await catererAPI.reviews(this.catererId, page)
        this.reviews = page === 1 ? data.reviews : [...this.reviews, ...data.reviews]
        this.page = data.page
        this.totalPages = data.totalPages
        this.state = 'ready'
      } catch {
        this.state = 'error'
      }
    }
  }
}
</script>

<style scoped>
.reviews__list {
  display: grid;
  gap: 16px;
  list-style: none;
}

.review {
  padding: 20px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
}

.review__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.review__name {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.review__date {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.review__stars {
  margin-left: auto;
  color: #e2e8f0;
  font-size: var(--cf-text-lg);
  letter-spacing: 1px;
  white-space: nowrap;
}

.review__stars .is-on {
  color: var(--cf-amber);
}

.review__comment {
  margin-top: 12px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.7;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.reviews__more {
  display: flex;
  justify-content: center;
  margin-top: 20px;
}

.reviews__error {
  margin-top: 12px;
}
</style>
