<!--
  Register Component
  Role: Public (Unauthenticated Users)
  Function: User registration for Customers and Catering Providers
  Features:
    - Role selection (Customer/Catering Provider), preselected by ?role=cateringProvider
    - Business information for providers
    - F&B license upload for providers
    - Form validation
-->
<template>
  <AuthShell
    wide
    :title="isProvider ? 'List your catering business' : 'Create your account'"
    :subtitle="isProvider ? 'Apply to sell on CaterFlow. We review every application before it goes live.' : 'Request quotes from caterers near you in minutes.'"
    :caption="isProvider ? 'Reach customers planning their next event.' : 'Great food makes the event.'"
  >
    <form class="reg" novalidate @submit.prevent="register">
      <p v-if="reason && !isProvider" class="cf-alert cf-alert--info" role="status">{{ reason }}</p>
      <fieldset class="reg__roles">
        <legend class="cf-sr-only">Account type</legend>
        <label :class="['reg__role', { 'is-selected': formData.role === 'customer' }]">
          <input v-model="formData.role" type="radio" value="customer" class="cf-sr-only" />
          <span class="reg__role-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
          </span>
          <span>
            <span class="reg__role-name">I'm planning an event</span>
            <span class="reg__role-desc">Customer account</span>
          </span>
        </label>
        <label :class="['reg__role', { 'is-selected': isProvider }]">
          <input v-model="formData.role" type="radio" value="cateringProvider" class="cf-sr-only" />
          <span class="reg__role-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17h16" /><path d="M5 17a7 7 0 0 1 14 0" /><path d="M12 7V5" /><path d="M3 20h18" /></svg>
          </span>
          <span>
            <span class="reg__role-name">I'm a caterer</span>
            <span class="reg__role-desc">Provider account</span>
          </span>
        </label>
      </fieldset>

      <div class="reg__grid">
        <UiInput v-model="formData.fullName" label="Full name" autocomplete="name" placeholder="Aisyah Rahman" required />
        <UiInput v-model="formData.username" label="Username" autocomplete="username" placeholder="aisyah" hint="You can sign in with this or your email. No @ sign." required />
      </div>

      <UiInput
        v-if="isProvider"
        v-model="formData.businessName"
        label="Business name"
        autocomplete="organization"
        placeholder="Dapur Aisyah Catering"
        required
      />

      <div class="reg__grid">
        <UiInput v-model="formData.email" label="Email" type="email" autocomplete="email" placeholder="you@example.com" required />
        <UiInput v-model="formData.phone" label="Phone" type="tel" autocomplete="tel" placeholder="+60 12-345 6789" required />
      </div>

      <UiTextarea v-model="formData.address" label="Address" rows="2" autocomplete="street-address" placeholder="Street, city, state" required />

      <section v-if="isProvider" class="reg__docs" aria-labelledby="reg-docs-title">
        <h2 id="reg-docs-title" class="reg__docs-title">Business documents</h2>
        <p class="reg__docs-sub">PDF, JPG or PNG, up to 5 MB each. Only our review team sees these.</p>
        <div class="reg__docs-grid">
          <div v-for="(label, key) in documentLabels" :key="key" :class="['reg__doc', { 'has-file': documents[key].preview }]">
            <input
              :id="`doc-${key}`"
              :ref="`${key}Input`"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              class="cf-sr-only reg__doc-input"
              @change="(e) => handleFileUpload(e, key)"
            />
            <span class="reg__doc-label">{{ label }}</span>
            <label v-if="!documents[key].preview" :for="`doc-${key}`" class="reg__doc-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
              Choose file
            </label>
            <div v-else class="reg__doc-file">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
              <span class="reg__doc-name" :title="documents[key].name">{{ truncate(documents[key].name) }}</span>
              <button type="button" class="reg__doc-remove" :aria-label="`Remove ${label}`" @click="removeFile(key)">×</button>
            </div>
          </div>
        </div>
      </section>

      <div class="reg__grid">
        <UiInput v-model="formData.password" label="Password" type="password" autocomplete="new-password" hint="At least 6 characters" required />
        <UiInput v-model="formData.confirmPassword" label="Confirm password" type="password" autocomplete="new-password" required />
      </div>

      <p v-if="error" class="cf-alert cf-alert--error" role="alert">{{ error }}</p>
      <p v-if="success" class="cf-alert cf-alert--success" role="status">{{ success }}</p>

      <UiButton type="submit" size="lg" block :loading="loading" :disabled="Boolean(success)">
        {{ isProvider ? 'Submit application' : 'Create account' }}
      </UiButton>
      <p class="reg__terms">Demo project: accounts you create live only in your local database.</p>
    </form>

    <p class="reg__switch">
      Already have an account?
      <router-link :to="loginLink" class="reg__link">Sign in</router-link>
    </p>
  </AuthShell>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { safeRedirect, signInReason } from '@/utils/redirect.js'
import AuthShell from '@/components/storefront/AuthShell.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

export default {
  components: { AuthShell, UiButton, UiInput, UiTextarea },
  data() {
    return {
      formData: {
        role: 'customer',
        fullName: '',
        username: '',
        email: '',
        phone: '',
        address: '',
        businessName: '',
        businessRegistration: null,
        foodLicense: null,
        bankStatement: null,
        halalCertificate: null,
        password: '',
        confirmPassword: ''
      },
      documents: {
        ssm: { preview: null, name: '' },
        foodLicense: { preview: null, name: '' },
        bankStatement: { preview: null, name: '' },
        halalCert: { preview: null, name: '' }
      },
      documentLabels: {
        ssm: 'Business Reg. / SSM',
        foodLicense: 'Food License',
        bankStatement: 'Bank Statement',
        halalCert: 'Halal Certificate'
      },
      error: '',
      success: '',
      loading: false
    }
  },
  computed: {
    isProvider() {
      return this.formData.role === 'cateringProvider'
    },
    redirect() {
      return typeof this.$route.query.redirect === 'string' ? this.$route.query.redirect : ''
    },
    loginLink() {
      return this.redirect ? { path: '/login', query: { redirect: this.redirect } } : '/login'
    },
    reason() {
      return signInReason(this.redirect)
    }
  },
  created() {
    if (this.$route.query.role === 'cateringProvider') {
      this.formData.role = 'cateringProvider'
    }
  },
  methods: {
    truncate(str) {
      if (str.length > 20) return str.substring(0, 17) + '...';
      return str;
    },
    handleFileUpload(e, docType) {
      const file = e.target.files[0]
      if (file) {
        // Check file size (5MB limit)
        if (file.size > 5 * 1024 * 1024) {
          this.error = `${this.getDocumentLabel(docType)} file size must be less than 5MB`
          return
        }

        this.documents[docType].name = file.name
        const reader = new FileReader()
        reader.onload = (e) => {
          this.documents[docType].preview = e.target.result
          
          // Map to formData fields
          const fieldMap = {
            ssm: 'businessRegistration',
            foodLicense: 'foodLicense',
            bankStatement: 'bankStatement',
            halalCert: 'halalCertificate'
          }
          this.formData[fieldMap[docType]] = e.target.result
        }
        reader.readAsDataURL(file)
        this.error = '' // Clear any previous errors
      }
    },
    removeFile(docType) {
      this.documents[docType].preview = null
      this.documents[docType].name = ''
      
      // Map to formData fields
      const fieldMap = {
        ssm: 'businessRegistration',
        foodLicense: 'foodLicense',
        bankStatement: 'bankStatement',
        halalCert: 'halalCertificate'
      }
      this.formData[fieldMap[docType]] = null
      
      // Clear the file input
      const refName = `${docType}Input`;
      if (this.$refs[refName] && this.$refs[refName][0]) {
        this.$refs[refName][0].value = ''
      }
    },
    getDocumentLabel(docType) {
      return this.documentLabels[docType]
    },
    async register() {
      this.error = ''
      this.success = ''
      this.loading = true

      try {
        // Validation
        if (String(this.formData.username || '').includes('@')) {
          throw new Error('Usernames cannot contain @')
        }

        if (this.formData.password !== this.formData.confirmPassword) {
          throw new Error('Passwords do not match')
        }

        if (this.formData.password.length < 6) {
          throw new Error('Password must be at least 6 characters')
        }

        if (this.formData.role === 'cateringProvider' && !this.formData.businessName) {
          throw new Error('Business name is required for catering providers')
        }

        // Validate all 4 documents for catering providers
        if (this.formData.role === 'cateringProvider') {
          if (!this.formData.businessRegistration) throw new Error('Business Registration (SSM) document is required')
          if (!this.formData.foodLicense) throw new Error('Food License document is required')
          if (!this.formData.bankStatement) throw new Error('Bank Statement document is required')
          if (!this.formData.halalCertificate) throw new Error('Halal Certificate document is required')
        }

        const authStore = useAuthStore()
        const result = await authStore.register(this.formData)

        if (result.success) {
          if (this.formData.role === 'cateringProvider') {
            this.success = 'Application submitted successfully! Redirecting...'
            setTimeout(() => {
              this.$router.push('/login')
            }, 3000)
          } else {
            this.success = 'Registration successful! Redirecting...'
            setTimeout(() => {
              this.$router.push(safeRedirect(this.redirect))
            }, 1500)
          }
        } else {
          this.error = result.message || 'Registration failed'
        }
      } catch (err) {
        this.error = err.message || 'An error occurred during registration';
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.reg {
  display: grid;
  gap: 18px;
}

.reg__roles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  border: 0;
}

.reg__role {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1.5px solid var(--cf-border);
  border-radius: var(--cf-radius);
  background: var(--cf-white);
  cursor: pointer;
  transition: border-color 0.15s var(--cf-ease), background 0.15s var(--cf-ease);
}

.reg__role:hover {
  border-color: var(--cf-green-600);
}

.reg__role:focus-within {
  box-shadow: var(--cf-focus);
}

.reg__role.is-selected {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.reg__role-icon {
  display: grid;
  flex: none;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  color: var(--cf-muted);
}

.reg__role.is-selected .reg__role-icon {
  background: var(--cf-green-600);
  color: var(--cf-white);
}

.reg__role-name {
  display: block;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
  line-height: 1.3;
}

.reg__role-desc {
  display: block;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.reg__grid {
  display: grid;
  gap: 18px;
}

.reg__docs {
  padding: 18px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-surface);
}

.reg__docs-title {
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
  font-weight: 700;
}

.reg__docs-sub {
  margin-top: 4px;
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.reg__docs-grid {
  display: grid;
  gap: 12px;
  margin-top: 14px;
}

.reg__doc {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 56px;
  padding: 10px 12px;
  border: 1px dashed var(--cf-border);
  border-radius: var(--cf-radius);
  background: var(--cf-white);
}

.reg__doc.has-file {
  border-style: solid;
  border-color: var(--cf-green-100);
}

.reg__doc-label {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.reg__doc-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.reg__doc-btn:hover {
  border-color: var(--cf-green-600);
}

.reg__doc-input:focus-visible ~ .reg__doc-btn {
  box-shadow: var(--cf-focus);
}

.reg__doc-file {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
}

.reg__doc-name {
  overflow: hidden;
  color: var(--cf-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reg__doc-remove {
  display: grid;
  flex: none;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 0;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-surface);
  color: var(--cf-muted);
  font-size: 18px;
  cursor: pointer;
}

.reg__doc-remove:hover {
  color: var(--cf-danger);
}

.reg__doc-remove:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.reg__terms {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  text-align: center;
}

.reg__switch {
  margin-top: 24px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  text-align: center;
}

.reg__link {
  color: var(--cf-green-700);
  font-weight: 600;
  text-decoration: none;
}

.reg__link:hover {
  text-decoration: underline;
}

@media (min-width: 480px) {
  .reg__grid,
  .reg__docs-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .reg__doc {
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
  }
}

@media (max-width: 479px) {
  .reg__roles {
    grid-template-columns: 1fr;
  }
}
</style>
