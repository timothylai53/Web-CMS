<template>
  <form class="review-form" novalidate @submit.prevent="submit">
    <div class="review-form__order">
      <p class="review-form__caterer">{{ catererName }}</p>
      <p class="review-form__meta">{{ order.packageName || 'Catering order' }} · {{ formatDate(order.eventDate) }}</p>
    </div>

    <div class="review-form__field">
      <p :id="ratingLabelId" class="cf-field__label">Your rating</p>
      <UiRating v-model="rating" input label="Your rating" :aria-labelledby="ratingLabelId" />
      <p class="review-form__rating-text" aria-live="polite">{{ ratingText }}</p>
      <p v-if="ratingError" class="cf-field__error" role="alert">{{ ratingError }}</p>
    </div>

    <UiTextarea
      v-model="comment"
      label="Tell others about the food and service (optional)"
      rows="5"
      maxlength="1000"
      placeholder="How was the food? Was the caterer on time?"
      :hint="`${comment.length}/1000`"
    />

    <p v-if="error" class="cf-alert cf-alert--error" role="alert">{{ error }}</p>

    <div class="review-form__actions">
      <UiButton variant="secondary" :disabled="saving" @click="$emit('cancel')">Cancel</UiButton>
      <UiButton type="submit" :loading="saving">Post review</UiButton>
    </div>
  </form>
</template>

<script>
import { reviewAPI } from '@/services/api'
import { formatDate } from '@/utils/format.js'
import UiButton from '@/components/ui/UiButton.vue'
import UiRating from '@/components/ui/UiRating.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const RATING_TEXT = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
let formCount = 0

export default {
  name: 'ReviewForm',
  components: { UiButton, UiRating, UiTextarea },
  props: {
    order: { type: Object, required: true }
  },
  emits: ['submitted', 'cancel'],
  data() {
    formCount += 1
    return {
      rating: 0,
      comment: '',
      ratingError: '',
      error: '',
      saving: false,
      ratingLabelId: `review-rating-${formCount}`
    }
  },
  computed: {
    catererName() {
      return this.order.providerId?.businessName || 'Your caterer'
    },
    ratingText() {
      return RATING_TEXT[this.rating] || 'Tap a star to rate'
    }
  },
  watch: {
    rating(value) {
      if (value) this.ratingError = ''
    }
  },
  methods: {
    formatDate,
    async submit() {
      this.error = ''
      if (!this.rating) {
        this.ratingError = 'Choose a rating from 1 to 5 stars.'
        return
      }
      if (this.comment.length > 1000) {
        this.error = 'Comment cannot be longer than 1000 characters.'
        return
      }
      this.saving = true
      try {
        const { data } = await reviewAPI.create({
          orderId: this.order._id,
          rating: this.rating,
          comment: this.comment.trim()
        })
        this.$emit('submitted', data.review)
      } catch (err) {
        this.error = err.response?.data?.message || "We couldn't post your review. Please try again."
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style scoped>
.review-form {
  display: grid;
  gap: 18px;
}

.review-form__order {
  padding: 12px 14px;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
}

.review-form__caterer {
  color: var(--cf-ink);
  font-weight: 700;
}

.review-form__meta {
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.review-form__field {
  display: grid;
  gap: 6px;
}

.review-form__rating-text {
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.review-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
