<!--
  Login Component
  Role: Public (Unauthenticated Users)
  Function: User authentication and login
  Features:
    - Email/password authentication
    - Role-based routing (customer, cateringProvider, superadmin)
    - Customers return to the page that sent them here (?redirect=)
    - Approval and activation status messages shown inline
-->
<template>
  <AuthShell title="Welcome back" subtitle="Sign in to request quotes, track orders and chat with caterers.">
    <form class="auth-form" novalidate @submit.prevent="login">
      <p v-if="reason" class="cf-alert cf-alert--info" role="status">{{ reason }}</p>
      <p v-if="error" class="cf-alert cf-alert--error" role="alert">{{ error }}</p>

      <UiInput
        v-model="username"
        label="Email or username"
        type="text"
        autocomplete="username"
        placeholder="you@example.com"
        required
      />
      <UiInput
        v-model="password"
        label="Password"
        type="password"
        autocomplete="current-password"
        placeholder="Your password"
        required
      />

      <div class="auth-form__row">
        <button type="button" class="auth-link" @click="forgotPassword">Forgot password?</button>
      </div>

      <UiButton type="submit" size="lg" block :loading="loading">Sign in</UiButton>
    </form>

    <p class="auth-switch">
      New to CaterFlow?
      <router-link :to="registerLink" class="auth-link">Create an account</router-link>
    </p>
  </AuthShell>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { safeRedirect, signInReason } from '@/utils/redirect.js'
import AuthShell from '@/components/storefront/AuthShell.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'

export default {
  components: { AuthShell, UiButton, UiInput },
  data() {
    return {
      username: '',
      password: '',
      error: '',
      loading: false
    }
  },
  computed: {
    redirect() {
      return typeof this.$route.query.redirect === 'string' ? this.$route.query.redirect : ''
    },
    registerLink() {
      return this.redirect ? { path: '/register', query: { redirect: this.redirect } } : '/register'
    },
    reason() {
      return signInReason(this.redirect)
    }
  },
  methods: {
    async login() {
      this.error = ''
      if (!this.username.trim() || !this.password) {
        this.error = 'Enter your email or username and your password.'
        return
      }

      this.loading = true
      try {
        const authStore = useAuthStore()
        const result = await authStore.login(this.username.trim(), this.password)

        if (result.success) {
          // Route based on user role
          if (result.role === 'superadmin') {
            await this.$router.push('/superadmin/dashboard')
          } else if (result.role === 'cateringProvider' || result.role === 'admin') {
            // Legacy admin support - redirect to provider dashboard
            await this.$router.push('/provider/dashboard')
          } else {
            await this.$router.push(safeRedirect(this.redirect))
          }
        } else if (result.isPending) {
          this.error = 'Your provider application is pending approval. Please wait for admin review.'
        } else if (result.isRejected) {
          this.error = result.message || 'Your provider application was rejected.'
        } else {
          this.error = result.message || 'Invalid username or password'
        }
      } catch (err) {
        this.error = 'An unexpected error occurred. Please try again.'
        console.error(err)
      } finally {
        this.loading = false
      }
    },
    forgotPassword() {
      const email = this.username && String(this.username).includes('@')
        ? String(this.username).trim()
        : ''
      this.$router.push({ path: '/forgot-password', query: email ? { email } : {} })
    }
  }
}
</script>

<style scoped>
.auth-form {
  display: grid;
  gap: 18px;
}

.auth-form__row {
  display: flex;
  justify-content: flex-end;
  margin-top: -6px;
}

.auth-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--cf-green-700);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.auth-link:hover {
  text-decoration: underline;
}

.auth-link:focus-visible {
  outline: none;
  border-radius: 4px;
  box-shadow: var(--cf-focus);
}

.auth-switch {
  margin-top: 24px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  text-align: center;
}
</style>
