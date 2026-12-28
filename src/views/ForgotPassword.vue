<template>
  <AuthShell title="Reset your password" subtitle="Enter the email on your account and we'll send you a reset link.">
    <p v-if="success" class="cf-alert cf-alert--success" role="status">{{ success }}</p>
    <form v-else class="auth-form" novalidate @submit.prevent="submitForgotPassword">
      <p v-if="error" class="cf-alert cf-alert--error" role="alert">{{ error }}</p>
      <UiInput v-model="email" label="Email" type="email" autocomplete="email" placeholder="you@example.com" required />
      <UiButton type="submit" size="lg" block :loading="loading">Send reset link</UiButton>
    </form>
    <router-link to="/login" class="auth-back">← Back to sign in</router-link>
  </AuthShell>
</template>

<script>
import { authAPI } from '@/services/api'
import AuthShell from '@/components/storefront/AuthShell.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'

export default {
  components: { AuthShell, UiButton, UiInput },
  data() {
    return {
      email: '',
      loading: false,
      error: '',
      success: ''
    }
  },
  mounted() {
    const emailFromQuery = String(this.$route.query?.email || '').trim()
    if (emailFromQuery) {
      this.email = emailFromQuery
    }
  },
  methods: {
    async submitForgotPassword() {
      this.error = ''
      this.success = ''

      const normalizedEmail = String(this.email || '').trim()
      if (!normalizedEmail) {
        this.error = 'Please enter your email address.'
        return
      }

      try {
        this.loading = true
        const response = await authAPI.forgotPassword(normalizedEmail)
        this.success = response?.data?.message || 'Reset link sent. Please check your email.'
      } catch (error) {
        this.error = error?.response?.data?.message || 'Failed to send reset link. Please try again.'
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.auth-form {
  display: grid;
  gap: 18px;
}

.auth-back {
  display: inline-flex;
  margin-top: 24px;
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.auth-back:hover {
  text-decoration: underline;
}

.auth-back:focus-visible {
  outline: none;
  border-radius: 4px;
  box-shadow: var(--cf-focus);
}
</style>
