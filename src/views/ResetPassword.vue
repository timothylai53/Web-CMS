<template>
  <AuthShell title="Set a new password" subtitle="Choose a password with at least 6 characters.">
    <p v-if="success" class="cf-alert cf-alert--success" role="status">{{ success }}</p>
    <form v-else class="auth-form" novalidate @submit.prevent="submitReset">
      <p v-if="error" class="cf-alert cf-alert--error" role="alert">{{ error }}</p>
      <UiInput v-model="password" label="New password" type="password" autocomplete="new-password" placeholder="At least 6 characters" required />
      <UiInput v-model="confirmPassword" label="Confirm password" type="password" autocomplete="new-password" placeholder="Repeat password" required />
      <UiButton type="submit" size="lg" block :loading="loading">Update password</UiButton>
    </form>
    <router-link to="/login" class="auth-back">{{ success ? 'Sign in now →' : '← Back to sign in' }}</router-link>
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
      password: '',
      confirmPassword: '',
      loading: false,
      error: '',
      success: ''
    }
  },
  computed: {
    resetToken() {
      return String(this.$route.query?.token || '').trim()
    }
  },
  mounted() {
    if (!this.resetToken) {
      this.error = 'Invalid reset link. Please request a new password reset email.'
    }
  },
  methods: {
    async submitReset() {
      this.error = ''
      this.success = ''

      if (!this.resetToken) {
        this.error = 'Invalid reset token. Please request a new reset link.'
        return
      }

      if (!this.password || this.password.length < 6) {
        this.error = 'Password must be at least 6 characters.'
        return
      }

      if (this.password !== this.confirmPassword) {
        this.error = 'Passwords do not match.'
        return
      }

      try {
        this.loading = true
        const response = await authAPI.resetPassword(this.resetToken, this.password)
        this.success = response?.data?.message || 'Password updated successfully. You can sign in now.'
        this.password = ''
        this.confirmPassword = ''
      } catch (error) {
        this.error = error?.response?.data?.message || 'Failed to reset password. Please try again.'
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
