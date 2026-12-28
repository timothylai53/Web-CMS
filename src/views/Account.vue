<template>
  <div class="cf-container cf-page">
    <header class="page-head">
      <div>
        <h1 class="page-head__title">My account</h1>
        <p class="page-head__sub">Your contact details and password.</p>
      </div>
    </header>

    <UiEmptyState
      v-if="loadError && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your account"
      :message="loadError"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <div v-else class="acct">
      <UiCard>
        <h2 class="acct__title"><UiIcon name="user" :size="18" /> Your details</h2>
        <p class="acct__note">Caterers see your name and phone number on the quotes you request.</p>

        <div v-if="!loaded" class="acct__loading">
          <UiSkeleton v-for="n in 4" :key="n" height="56px" />
        </div>

        <form v-else class="acct__form" novalidate @submit.prevent="saveDetails">
          <div class="acct__email">
            <p class="acct__label">Email</p>
            <p class="acct__value">{{ email }}</p>
            <p class="acct__hint">You sign in with this email, so it can't be changed here.</p>
          </div>
          <div>
            <UiInput v-model="details.fullName" label="Full name" autocomplete="name" :error="detailErrors.fullName" />
          </div>
          <div>
            <UiInput
              v-model="details.phone"
              label="Phone number"
              type="tel"
              autocomplete="tel"
              placeholder="e.g. 012-345 6789"
              :error="detailErrors.phone"
            />
          </div>
          <div>
            <UiTextarea
              v-model="details.address"
              label="Address"
              rows="3"
              autocomplete="street-address"
              hint="Optional. Handy when a caterer asks where you are based."
              :error="detailErrors.address"
            />
          </div>
          <div class="acct__actions">
            <UiButton type="submit" :loading="savingDetails" :disabled="!detailsChanged">Save details</UiButton>
          </div>
        </form>
      </UiCard>

      <UiCard>
        <h2 class="acct__title"><UiIcon name="shield" :size="18" /> Password</h2>
        <p class="acct__note">Use at least 6 characters. You stay signed in on this device.</p>

        <form class="acct__form" novalidate @submit.prevent="savePassword">
          <!-- Lets password managers match the new password to this account -->
          <input class="cf-sr-only" type="email" name="username" autocomplete="username" :value="email" readonly tabindex="-1" aria-hidden="true" />
          <div>
            <UiInput v-model="password.current" label="Current password" type="password" autocomplete="current-password" :error="passwordErrors.current" />
          </div>
          <div>
            <UiInput v-model="password.next" label="New password" type="password" autocomplete="new-password" :error="passwordErrors.next" />
          </div>
          <div>
            <UiInput v-model="password.confirm" label="Confirm new password" type="password" autocomplete="new-password" :error="passwordErrors.confirm" />
          </div>
          <div class="acct__actions">
            <UiButton type="submit" variant="secondary" :loading="savingPassword">Change password</UiButton>
          </div>
        </form>
      </UiCard>
    </div>
  </div>
</template>

<script>
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { detailsFromUser, passwordErrors, profileChanged, profileErrors } from '@/utils/accountForm.js'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const emptyPassword = () => ({ current: '', next: '', confirm: '' })

export default {
  name: 'AccountPage',
  components: { UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiSkeleton, UiTextarea },
  setup() {
    return { authStore: useAuthStore(), toast: useToastStore() }
  },
  data() {
    return {
      loading: false,
      loaded: false,
      loadError: '',
      email: '',
      saved: detailsFromUser(null),
      details: detailsFromUser(null),
      detailErrors: {},
      savingDetails: false,
      password: emptyPassword(),
      passwordErrors: {},
      savingPassword: false
    }
  },
  computed: {
    detailsChanged() {
      return profileChanged(this.saved, this.details)
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    async load() {
      this.loading = true
      try {
        const { data } = await api.get('/users/profile')
        this.email = data.email
        this.saved = detailsFromUser(data)
        this.details = detailsFromUser(data)
        this.loadError = ''
        this.loaded = true
      } catch (error) {
        this.loadError = error.response?.data?.message || "Check your connection and try again."
      } finally {
        this.loading = false
      }
    },
    async saveDetails() {
      this.detailErrors = profileErrors(this.details)
      if (Object.keys(this.detailErrors).length) return
      this.savingDetails = true
      try {
        const body = Object.fromEntries(Object.entries(this.details).map(([key, value]) => [key, value.trim()]))
        const { data } = await api.put('/users/profile', body)
        this.saved = detailsFromUser(data.user)
        this.details = detailsFromUser(data.user)
        this.authStore.updateUser(data.user)
        this.toast.show('Your details are saved.', 'success')
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't save your details. Try again.", 'error')
      } finally {
        this.savingDetails = false
      }
    },
    async savePassword() {
      this.passwordErrors = passwordErrors(this.password)
      if (Object.keys(this.passwordErrors).length) return
      this.savingPassword = true
      try {
        await api.put('/users/change-password', { currentPassword: this.password.current, newPassword: this.password.next })
        this.password = emptyPassword()
        this.toast.show('Your password is changed.', 'success')
      } catch (error) {
        const message = error.response?.data?.message
        if (message === 'Current password is incorrect') {
          this.passwordErrors = { current: message }
        } else {
          this.toast.show(message || "We couldn't change your password. Try again.", 'error')
        }
      } finally {
        this.savingPassword = false
      }
    }
  }
}
</script>

<style scoped>
.page-head {
  margin-bottom: 24px;
}

.page-head__title {
  font-size: var(--cf-text-2xl);
}

.page-head__sub {
  margin-top: 4px;
  color: var(--cf-muted);
}

.acct {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  align-items: start;
  gap: 20px;
}

.acct__title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
}

.acct__note {
  margin-top: 4px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.acct__loading,
.acct__form {
  display: grid;
  gap: 16px;
  margin-top: 20px;
}

.acct__email {
  padding: 12px 14px;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
}

.acct__label {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.acct__value {
  margin-top: 2px;
  color: var(--cf-ink);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.acct__hint {
  margin-top: 2px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.acct__actions {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 899px) {
  .acct {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
