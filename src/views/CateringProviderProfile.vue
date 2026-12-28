<!--
  Catering Provider Profile: shop branding, operations, documents, banking and password.
  Business name, bank account and documents need super-admin approval (decided by the API).
-->
<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Shop profile</h1>
        <p class="pp-sub">How your shop looks to customers, when you take orders, and how you get paid.</p>
      </div>
      <div v-if="shopLink" class="pp-actions">
        <UiButton variant="secondary" :to="shopLink"><UiIcon name="store" :size="16" /> View my shop</UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="loadError && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your profile"
      :message="loadError"
    >
      <UiButton :loading="loading" @click="loadProfile">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="prof__loading">
      <UiSkeleton height="44px" />
      <UiSkeleton height="260px" />
      <UiSkeleton height="200px" />
    </div>

    <template v-else>
      <UiTabs v-model="tab" :tabs="tabs" label="Profile sections" />

      <!-- Shop -->
      <form v-if="tab === 'shop'" class="prof" novalidate @submit.prevent="saveBranding">
        <UiCard>
          <h2 class="pp-section-title">Branding</h2>
          <p class="pp-muted prof__intro">Your cover photo and logo appear at the top of your shop page.</p>

          <div class="brand">
            <div class="brand__cover">
              <img v-if="profileData.banner" :src="assetUrl(profileData.banner)" alt="Cover photo" class="brand__cover-img" />
              <div v-else class="brand__cover-empty"><UiIcon name="upload" :size="20" /> No cover photo yet</div>
            </div>
            <div class="brand__row">
              <div class="brand__logo">
                <img v-if="profileData.logo" :src="assetUrl(profileData.logo)" alt="Logo" />
                <UiIcon v-else name="store" :size="26" />
              </div>
              <div class="brand__name">
                <strong>{{ profileData.businessName || 'Your business name' }}</strong>
                <span class="pp-muted">{{ profileData.address ? firstLine(profileData.address) : 'Your address' }}</span>
              </div>
            </div>
          </div>

          <div class="brand__controls">
            <div class="brand__control">
              <span class="cf-field__label">Cover photo</span>
              <div class="brand__btns">
                <UiButton variant="secondary" size="sm" @click="$refs.bannerInput.click()">
                  <UiIcon name="upload" :size="14" /> {{ profileData.banner ? 'Change cover' : 'Upload cover' }}
                </UiButton>
                <UiButton v-if="profileData.banner" variant="ghost" size="sm" @click="removeBanner">Remove</UiButton>
              </div>
              <p v-if="errors.banner" class="prof__error" role="alert">{{ errors.banner }}</p>
              <p v-else class="cf-field__hint">PNG or JPG, wide (16:9), up to 5 MB.</p>
              <input ref="bannerInput" type="file" accept="image/*" hidden @change="handleBannerUpload" />
            </div>
            <div class="brand__control">
              <span class="cf-field__label">Logo</span>
              <div class="brand__btns">
                <UiButton variant="secondary" size="sm" @click="$refs.logoInput.click()">
                  <UiIcon name="upload" :size="14" /> {{ profileData.logo ? 'Change logo' : 'Upload logo' }}
                </UiButton>
                <UiButton v-if="profileData.logo" variant="ghost" size="sm" @click="removeLogo">Remove</UiButton>
              </div>
              <p v-if="errors.logo" class="prof__error" role="alert">{{ errors.logo }}</p>
              <p v-else class="cf-field__hint">Square PNG or JPG, up to 2 MB.</p>
              <input ref="logoInput" type="file" accept="image/*" hidden @change="handleLogoUpload" />
            </div>
          </div>
        </UiCard>

        <UiCard>
          <h2 class="pp-section-title">Shop details</h2>
          <div class="prof__grid">
            <div class="prof__wide">
              <UiInput
                v-model="profileData.businessName"
                label="Business name"
                autocomplete="organization"
                :hint="pendingChanges.businessName ? 'A new name is waiting for CaterFlow approval. Customers still see the current one.' : 'Changing your name needs CaterFlow approval before customers see it.'"
              />
              <UiBadge v-if="pendingChanges.businessName" tone="amber" class="prof__pending">Name change pending</UiBadge>
            </div>
            <UiInput v-model="profileData.phone" label="Phone for customers" type="tel" autocomplete="tel" placeholder="+60 12-345 6789" />
            <UiInput v-model="profileData.email" label="Email for customers" type="email" autocomplete="email" :error="errors.email" />
            <div class="prof__wide">
              <UiTextarea v-model="profileData.address" label="Address" :rows="3" />
            </div>
            <div class="prof__wide">
              <UiTextarea
                v-model="profileData.aboutUs"
                label="About your shop"
                :rows="6"
                maxlength="1000"
                placeholder="Your story, your speciality, the events you love doing…"
                :hint="`${(profileData.aboutUs || '').length} / 1000 characters`"
              />
            </div>
          </div>
        </UiCard>

        <UiCard>
          <div class="prof__card-head">
            <div>
              <h2 class="pp-section-title">Photo gallery</h2>
              <p class="pp-muted prof__intro">Photos of past events and buffet setups. {{ profileData.gallery.length }} of 12 used.</p>
            </div>
          </div>
          <div class="gallery">
            <div v-for="(photo, index) in profileData.gallery" :key="index" class="gallery__item">
              <img :src="assetUrl(photo)" :alt="`Gallery photo ${index + 1}`" loading="lazy" />
              <button type="button" class="gallery__remove" :aria-label="`Remove photo ${index + 1}`" @click="removeGalleryPhoto(index)">
                <UiIcon name="x" :size="14" />
              </button>
            </div>
            <button v-if="profileData.gallery.length < 12" type="button" class="gallery__add" @click="$refs.galleryInput.click()">
              <UiIcon name="plus" :size="20" />
              <span>Add photos</span>
            </button>
          </div>
          <p v-if="errors.gallery" class="prof__error" role="alert">{{ errors.gallery }}</p>
          <p v-else class="cf-field__hint">PNG or JPG, up to 3 MB each.</p>
          <input ref="galleryInput" type="file" accept="image/*" multiple hidden @change="handleGalleryUpload" />
        </UiCard>

        <div class="prof__save">
          <UiButton type="submit" :loading="saving === 'branding'">Save shop details</UiButton>
        </div>
      </form>

      <!-- Operations -->
      <form v-else-if="tab === 'operations'" class="prof" novalidate @submit.prevent="saveOperations">
        <UiCard>
          <h2 class="pp-section-title">Where you deliver</h2>
          <fieldset class="choice">
            <legend class="cf-sr-only">Service area</legend>
            <label :class="['choice__card', { 'choice__card--on': profileData.serviceAreaType === 'radius' }]">
              <input v-model="profileData.serviceAreaType" type="radio" value="radius" />
              <span><strong>Distance from my kitchen</strong><small>Deliver anywhere within a set number of km.</small></span>
            </label>
            <label :class="['choice__card', { 'choice__card--on': profileData.serviceAreaType === 'specific' }]">
              <input v-model="profileData.serviceAreaType" type="radio" value="specific" />
              <span><strong>Chosen states</strong><small>Only deliver to the states you pick.</small></span>
            </label>
          </fieldset>

          <div v-if="profileData.serviceAreaType === 'radius'" class="prof__narrow">
            <UiInput v-model.number="profileData.deliveryRadius" label="Delivery distance (km)" type="number" min="1" max="100" :error="errors.deliveryRadius" />
          </div>
          <div v-else>
            <p class="cf-field__label prof__label">States you deliver to</p>
            <div class="states">
              <label v-for="location in availableLocations" :key="location" class="states__item">
                <input v-model="profileData.serviceLocations" type="checkbox" :value="location" />
                <span>{{ location }}</span>
              </label>
            </div>
            <p v-if="errors.serviceLocations" class="prof__error" role="alert">{{ errors.serviceLocations }}</p>
          </div>
        </UiCard>

        <UiCard>
          <h2 class="pp-section-title">Order rules</h2>
          <div class="prof__grid">
            <UiInput
              v-model.number="profileData.leadTimeDays"
              label="Notice needed (days)"
              type="number"
              min="1"
              max="30"
              hint="How many days ahead customers must book."
              :error="errors.leadTimeDays"
            />
            <UiInput
              v-model.number="profileData.minimumOrderValue"
              label="Minimum order (RM)"
              type="number"
              min="0"
              step="50"
              :hint="`Shown to customers as a minimum of ${formatRM(profileData.minimumOrderValue)}.`"
              :error="errors.minimumOrderValue"
            />
          </div>
        </UiCard>

        <UiCard>
          <h2 class="pp-section-title">Opening hours</h2>
          <div class="hours">
            <div v-for="day in daysOfWeek" :key="day" :class="['hours__row', { 'hours__row--off': !profileData.operatingDays.includes(day) }]">
              <label class="hours__day">
                <input v-model="profileData.operatingDays" type="checkbox" :value="day" />
                <span>{{ day }}</span>
              </label>
              <div v-if="profileData.operatingDays.includes(day)" class="hours__times">
                <input v-model="profileData.operatingHours[day].open" type="time" class="cf-field__control hours__time" :aria-label="`${day} opening time`" />
                <span class="pp-muted">to</span>
                <input v-model="profileData.operatingHours[day].close" type="time" class="cf-field__control hours__time" :aria-label="`${day} closing time`" />
              </div>
              <span v-else class="pp-muted hours__closed">Closed</span>
            </div>
          </div>
          <p v-if="errors.operatingDays" class="prof__error" role="alert">{{ errors.operatingDays }}</p>
        </UiCard>

        <div class="prof__save">
          <UiButton type="submit" :loading="saving === 'operations'">Save order rules</UiButton>
        </div>
      </form>

      <!-- Documents -->
      <section v-else-if="tab === 'documents'" class="prof">
        <UiCard>
          <h2 class="pp-section-title">Business documents</h2>
          <p class="pp-muted prof__intro">A CaterFlow admin checks every upload before it counts. PDF, JPG or PNG, up to 5 MB.</p>
          <div class="docs">
            <div v-for="doc in documentTypes" :key="doc.key" class="docs__item">
              <div class="docs__icon"><UiIcon name="file-text" :size="20" /></div>
              <div class="docs__body">
                <strong>{{ doc.label }}</strong>
                <span class="pp-muted">{{ doc.help }}</span>
                <UiBadge :tone="docStatus(doc.key).tone" class="docs__badge">{{ docStatus(doc.key).label }}</UiBadge>
              </div>
              <UiButton variant="secondary" size="sm" :loading="uploadingDoc === doc.key" :disabled="!!uploadingDoc && uploadingDoc !== doc.key" @click="selectDocument(doc.key)">
                <UiIcon name="upload" :size="14" /> {{ documents[doc.key].current || documents[doc.key].pending ? 'Replace' : 'Upload' }}
              </UiButton>
              <input :ref="doc.ref" type="file" accept=".pdf,.jpg,.jpeg,.png" hidden @change="handleDocUpload($event, doc.key)" />
            </div>
          </div>
          <p v-if="errors.documents" class="prof__error" role="alert">{{ errors.documents }}</p>
        </UiCard>
      </section>

      <!-- Banking -->
      <form v-else-if="tab === 'banking'" class="prof" novalidate @submit.prevent="saveFinancial">
        <UiCard>
          <h2 class="pp-section-title">Payout account</h2>
          <div class="prof__grid">
            <div class="prof__wide">
              <UiInput
                v-model="profileData.bankAccount"
                label="Bank account number"
                inputmode="numeric"
                autocomplete="off"
                :hint="pendingChanges.bankAccount ? 'A new account number is waiting for CaterFlow approval.' : 'Changing your account number needs CaterFlow approval.'"
              />
              <UiBadge v-if="pendingChanges.bankAccount" tone="amber" class="prof__pending">Account change pending</UiBadge>
            </div>
            <UiSelect v-model="profileData.bankName" label="Bank" placeholder="Choose your bank" :options="bankOptions" />
            <UiInput v-model="profileData.accountHolderName" label="Account holder name" autocomplete="name" />
          </div>

          <div class="qr">
            <div class="qr__preview">
              <img v-if="qrIsImage" :src="assetUrl(profileData.bankQr)" alt="Payment QR code" />
              <UiIcon v-else :name="profileData.bankQr ? 'file-text' : 'grid'" :size="28" />
            </div>
            <div class="qr__body">
              <strong>Payment QR code</strong>
              <span class="pp-muted">{{ profileData.bankQrFileName || (profileData.bankQr ? 'QR code on file' : 'Customers can scan this to pay you.') }}</span>
              <div class="brand__btns">
                <UiButton variant="secondary" size="sm" @click="$refs.qrInput.click()">
                  <UiIcon name="upload" :size="14" /> {{ profileData.bankQr ? 'Replace QR' : 'Upload QR' }}
                </UiButton>
              </div>
              <p v-if="errors.bankQr" class="prof__error" role="alert">{{ errors.bankQr }}</p>
              <p v-else class="cf-field__hint">JPG, PNG or PDF, up to 5 MB.</p>
            </div>
            <input ref="qrInput" type="file" accept="image/*,application/pdf" hidden @change="handleQrUpload" />
          </div>
        </UiCard>

        <UiCard>
          <h2 class="pp-section-title">Notifications</h2>
          <div class="notify">
            <label class="notify__item">
              <input v-model="profileData.notifications.email" type="checkbox" />
              <span><strong>Email</strong><small>New orders, quote requests and payments.</small></span>
            </label>
            <label class="notify__item">
              <input v-model="profileData.notifications.sms" type="checkbox" />
              <span><strong>SMS</strong><small>Urgent updates by text message.</small></span>
            </label>
            <label class="notify__item">
              <input v-model="profileData.notifications.dashboard" type="checkbox" />
              <span><strong>Dashboard alerts</strong><small>Pop-up alerts while you are signed in.</small></span>
            </label>
          </div>
        </UiCard>

        <div class="prof__save">
          <UiButton type="submit" :loading="saving === 'financial'">Save banking settings</UiButton>
        </div>
      </form>

      <!-- Password -->
      <form v-else class="prof" novalidate @submit.prevent="changePassword">
        <UiCard>
          <h2 class="pp-section-title">Change password</h2>
          <div class="prof__grid prof__grid--password">
            <div class="prof__wide">
              <UiInput v-model="securityData.currentPassword" label="Current password" type="password" autocomplete="current-password" :error="errors.currentPassword" />
            </div>
            <UiInput v-model="securityData.newPassword" label="New password" type="password" autocomplete="new-password" hint="At least 6 characters." :error="errors.newPassword" />
            <UiInput v-model="securityData.confirmPassword" label="Confirm new password" type="password" autocomplete="new-password" :error="errors.confirmPassword" />
          </div>
        </UiCard>
        <div class="prof__save">
          <UiButton type="submit" :loading="saving === 'password'">Change password</UiButton>
        </div>
      </form>
    </template>
  </div>
</template>

<script>
import axios from 'axios'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { assetUrl } from '@/services/api'
import { formatRM } from '@/utils/format.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const TABS = [
  { value: 'shop', label: 'Shop' },
  { value: 'operations', label: 'Order rules' },
  { value: 'documents', label: 'Documents' },
  { value: 'banking', label: 'Banking' },
  { value: 'password', label: 'Password' }
]
const BANKS = ['Maybank', 'CIMB', 'Public Bank', 'RHB Bank', 'Hong Leong Bank', 'AmBank', 'Bank Islam', 'Bank Rakyat', 'Affin Bank', 'Alliance Bank']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MB = 1024 * 1024

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback

// Reads a picked file as a data URL (how the API stores images and documents)
const readFile = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = e => resolve(e.target.result)
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

export default {
  name: 'CateringProviderProfile',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiSelect, UiSkeleton, UiTabs, UiTextarea },
  data() {
    return {
      loading: false,
      loaded: false,
      loadError: '',
      saving: '',
      uploadingDoc: '',
      errors: {},
      profileData: {
        // Brand Identity
        businessName: '',
        address: '',
        phone: '',
        email: '',
        logo: null,
        banner: null,
        aboutUs: '',
        gallery: [],

        // Operations
        serviceAreaType: 'radius',
        deliveryRadius: 50,
        serviceLocations: [],
        leadTimeDays: 3,
        minimumOrderValue: 500,
        operatingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        operatingHours: Object.fromEntries(DAYS.map(day => [day, { open: '09:00', close: '18:00' }])),

        // Financial
        bankAccount: '',
        bankName: '',
        accountHolderName: '',
        bankQr: null,
        bankQrFileName: '',
        notifications: {
          email: true,
          sms: false,
          dashboard: true
        }
      },
      documents: {
        businessRegistration: { current: null, pending: false },
        foodLicense: { current: null, pending: false },
        bankStatement: { current: null, pending: false },
        halalCertificate: { current: null, pending: false }
      },
      pendingChanges: {
        businessName: false,
        bankAccount: false
      },
      securityData: {
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      },
      daysOfWeek: DAYS,
      tabs: TABS,
      bankOptions: BANKS.map(bank => ({ value: bank, label: bank === 'CIMB' ? 'CIMB Bank' : bank })),
      documentTypes: [
        { key: 'businessRegistration', ref: 'ssmInput', label: 'Business registration (SSM)', help: 'Your company or business registration certificate.' },
        { key: 'foodLicense', ref: 'foodLicenseInput', label: 'Food licence', help: 'Food premises or food handling licence.' },
        { key: 'bankStatement', ref: 'bankStatementInput', label: 'Bank statement', help: 'A recent statement showing your payout account.' },
        { key: 'halalCertificate', ref: 'halalCertInput', label: 'Halal certificate', help: 'Only if you serve halal food.' }
      ],
      availableLocations: [
        'Kuala Lumpur', 'Selangor', 'Putrajaya', 'Negeri Sembilan',
        'Melaka', 'Johor', 'Pahang', 'Terengganu', 'Kelantan',
        'Perak', 'Penang', 'Kedah', 'Perlis', 'Sabah', 'Sarawak'
      ]
    }
  },
  computed: {
    tab: {
      get() {
        const value = this.$route.query.tab
        return TABS.some(t => t.value === value) ? value : 'shop'
      },
      set(value) {
        this.errors = {}
        this.$router.replace({ query: { ...this.$route.query, tab: value } })
      }
    },
    shopLink() {
      const id = useAuthStore().user?.id
      return id ? `/caterers/${id}` : ''
    },
    qrIsImage() {
      const qr = String(this.profileData.bankQr || '')
      return qr.startsWith('data:image') || /^https?:/.test(qr)
    }
  },
  mounted() {
    this.loadProfile()
  },
  methods: {
    assetUrl,
    formatRM,
    getAuthHeaders() {
      const authStore = useAuthStore()
      return {
        headers: { Authorization: `Bearer ${authStore.token}` }
      }
    },
    firstLine(text) {
      return String(text || '').split('\n')[0]
    },
    async loadProfile() {
      this.loading = true
      try {
        const response = await axios.get(API_URL + '/provider/profile', this.getAuthHeaders())
        const { profile = {}, documents = {}, pendingChanges = {} } = response.data || {}
        const hours = profile.operatingHours || {}
        Object.assign(this.profileData, profile, {
          // Every day needs open/close times, even if the saved profile skipped some
          operatingHours: Object.fromEntries(DAYS.map(day => [day, { open: '09:00', close: '18:00', ...(hours[day] || {}) }])),
          notifications: { ...this.profileData.notifications, ...(profile.notifications || {}) },
          gallery: Array.isArray(profile.gallery) ? profile.gallery : [],
          serviceLocations: Array.isArray(profile.serviceLocations) ? profile.serviceLocations : [],
          operatingDays: Array.isArray(profile.operatingDays) ? profile.operatingDays : this.profileData.operatingDays
        })
        Object.assign(this.documents, documents)
        Object.assign(this.pendingChanges, pendingChanges)
        this.loadError = ''
        this.loaded = true
      } catch (error) {
        console.error('Error loading profile:', error)
        this.loadError = errorMessage(error, 'Check your connection and try again.')
      } finally {
        this.loading = false
      }
    },
    // After a save, take the approval flags (and the approved name/account) from the server
    async refreshApprovals() {
      try {
        const response = await axios.get(API_URL + '/provider/profile', this.getAuthHeaders())
        const { profile = {}, documents = {}, pendingChanges = {} } = response.data || {}
        this.profileData.businessName = profile.businessName || ''
        this.profileData.bankAccount = profile.bankAccount || ''
        Object.assign(this.documents, documents)
        Object.assign(this.pendingChanges, pendingChanges)
      } catch (error) {
        console.error('Error refreshing profile:', error)
      }
    },
    setError(key, message) {
      this.errors = { ...this.errors, [key]: message }
    },
    clearError(key) {
      const { [key]: _gone, ...rest } = this.errors
      this.errors = rest
    },

    // Image Uploads
    async pickImage(e, key, maxMb, apply) {
      const file = e.target.files[0]
      e.target.value = ''
      if (!file) return
      if (!file.type.startsWith('image/')) {
        this.setError(key, 'Choose a PNG or JPG image.')
        return
      }
      if (file.size > maxMb * MB) {
        this.setError(key, `That image is over ${maxMb} MB. Choose a smaller one.`)
        return
      }
      this.clearError(key)
      apply(await readFile(file))
    },
    handleLogoUpload(e) {
      return this.pickImage(e, 'logo', 2, data => { this.profileData.logo = data })
    },
    removeLogo() {
      this.profileData.logo = null
    },
    handleBannerUpload(e) {
      return this.pickImage(e, 'banner', 5, data => { this.profileData.banner = data })
    },
    removeBanner() {
      this.profileData.banner = null
    },
    async handleGalleryUpload(e) {
      const files = Array.from(e.target.files)
      e.target.value = ''
      const room = 12 - this.profileData.gallery.length
      const fit = files.filter(file => file.type.startsWith('image/') && file.size <= 3 * MB)
      const added = fit.slice(0, Math.max(room, 0))
      const problems = []
      if (fit.length < files.length) problems.push(`${files.length - fit.length} skipped (not an image or over 3 MB)`)
      if (added.length < fit.length) problems.push(`${fit.length - added.length} skipped (the gallery holds 12 photos)`)
      if (problems.length) this.setError('gallery', `Some photos weren't added: ${problems.join('; ')}.`)
      else this.clearError('gallery')
      for (const file of added) {
        this.profileData.gallery.push(await readFile(file))
      }
    },
    removeGalleryPhoto(index) {
      this.profileData.gallery.splice(index, 1)
    },
    async handleQrUpload(e) {
      const file = e.target.files[0]
      e.target.value = ''
      if (!file) return
      if (!(file.type.startsWith('image/') || file.type === 'application/pdf')) {
        this.setError('bankQr', 'Choose a JPG, PNG or PDF file.')
        return
      }
      if (file.size > 5 * MB) {
        this.setError('bankQr', 'That file is over 5 MB. Choose a smaller one.')
        return
      }
      this.clearError('bankQr')
      this.profileData.bankQrFileName = file.name
      this.profileData.bankQr = await readFile(file)
    },

    // Document Management
    selectDocument(docType) {
      const ref = this.documentTypes.find(doc => doc.key === docType).ref
      const input = this.$refs[ref]
      ;(Array.isArray(input) ? input[0] : input).click()
    },
    async handleDocUpload(e, docType) {
      const file = e.target.files[0]
      e.target.value = ''
      if (!file || this.uploadingDoc) return
      const okType = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)
      if (!okType) {
        this.setError('documents', 'Documents must be a PDF, JPG or PNG file.')
        return
      }
      if (file.size > 5 * MB) {
        this.setError('documents', 'That document is over 5 MB. Choose a smaller file.')
        return
      }
      this.clearError('documents')
      this.uploadingDoc = docType
      try {
        await axios.post(API_URL + '/provider/upload-document', {
          documentType: docType,
          documentData: await readFile(file)
        }, this.getAuthHeaders())
        this.documents[docType].pending = true
        useToastStore().show('Document uploaded. A CaterFlow admin will review it.', 'success')
      } catch (error) {
        console.error('Error uploading document:', error)
        this.setError('documents', errorMessage(error, "We couldn't upload that document. Try again."))
      } finally {
        this.uploadingDoc = ''
      }
    },
    docStatus(docType) {
      if (this.documents[docType].pending) return { label: 'Waiting for review', tone: 'amber' }
      if (this.documents[docType].current) return { label: 'Verified', tone: 'green' }
      return { label: 'Not uploaded', tone: 'gray' }
    },

    // Save Methods
    async saveBranding() {
      if (this.saving) return
      const email = String(this.profileData.email || '').trim()
      if (email && !EMAIL.test(email)) {
        this.setError('email', 'Enter an email like name@example.com.')
        return
      }
      this.clearError('email')
      const nameBefore = this.profileData.businessName
      this.saving = 'branding'
      try {
        await axios.put(API_URL + '/provider/profile/branding', {
          ...this.profileData,
          email
        }, this.getAuthHeaders())
        await this.refreshApprovals()
        const waiting = this.pendingChanges.businessName && this.profileData.businessName !== String(nameBefore || '').trim()
        useToastStore().show(waiting
          ? 'Shop details saved. Your new business name is waiting for approval.'
          : 'Shop details saved.', 'success')
      } catch (error) {
        console.error('Error saving branding:', error)
        useToastStore().show(errorMessage(error, "We couldn't save your shop details. Try again."), 'error')
      } finally {
        this.saving = ''
      }
    },
    async saveOperations() {
      if (this.saving) return
      const p = this.profileData
      const errors = {}
      if (p.serviceAreaType === 'radius' && !(Number(p.deliveryRadius) >= 1 && Number(p.deliveryRadius) <= 100)) {
        errors.deliveryRadius = 'Enter a distance from 1 to 100 km.'
      }
      if (p.serviceAreaType === 'specific' && !p.serviceLocations.length) {
        errors.serviceLocations = 'Pick at least one state.'
      }
      if (!(Number.isInteger(Number(p.leadTimeDays)) && Number(p.leadTimeDays) >= 1 && Number(p.leadTimeDays) <= 30)) {
        errors.leadTimeDays = 'Enter a whole number of days from 1 to 30.'
      }
      if (p.minimumOrderValue === '' || !(Number(p.minimumOrderValue) >= 0)) {
        errors.minimumOrderValue = 'Enter an amount of RM 0 or more.'
      }
      if (!p.operatingDays.length) {
        errors.operatingDays = 'Open on at least one day.'
      } else if (p.operatingDays.some(day => !p.operatingHours[day].open || !p.operatingHours[day].close || p.operatingHours[day].close <= p.operatingHours[day].open)) {
        errors.operatingDays = 'Each open day needs a closing time after its opening time.'
      }
      this.errors = errors
      if (Object.keys(errors).length) return

      this.saving = 'operations'
      try {
        await axios.put(API_URL + '/provider/profile/operations', {
          serviceAreaType: p.serviceAreaType,
          deliveryRadius: Number(p.deliveryRadius),
          serviceLocations: p.serviceLocations,
          leadTimeDays: Number(p.leadTimeDays),
          minimumOrderValue: Number(p.minimumOrderValue),
          operatingDays: DAYS.filter(day => p.operatingDays.includes(day)),
          operatingHours: p.operatingHours
        }, this.getAuthHeaders())
        useToastStore().show('Order rules saved.', 'success')
      } catch (error) {
        console.error('Error saving operations:', error)
        useToastStore().show(errorMessage(error, "We couldn't save your order rules. Try again."), 'error')
      } finally {
        this.saving = ''
      }
    },
    async saveFinancial() {
      if (this.saving) return
      const accountBefore = String(this.profileData.bankAccount || '').trim()
      this.saving = 'financial'
      try {
        await axios.put(API_URL + '/provider/profile/financial', {
          bankAccount: accountBefore,
          bankName: this.profileData.bankName,
          accountHolderName: this.profileData.accountHolderName,
          bankQr: this.profileData.bankQr,
          bankQrFileName: this.profileData.bankQrFileName,
          notifications: this.profileData.notifications
        }, this.getAuthHeaders())
        await this.refreshApprovals()
        const waiting = this.pendingChanges.bankAccount && this.profileData.bankAccount !== accountBefore
        useToastStore().show(waiting
          ? 'Banking settings saved. Your new account number is waiting for approval.'
          : 'Banking settings saved.', 'success')
      } catch (error) {
        console.error('Error saving financial settings:', error)
        useToastStore().show(errorMessage(error, "We couldn't save your banking settings. Try again."), 'error')
      } finally {
        this.saving = ''
      }
    },
    async changePassword() {
      if (this.saving) return
      const s = this.securityData
      const errors = {}
      if (!s.currentPassword) errors.currentPassword = 'Enter your current password.'
      if (s.newPassword.length < 6) errors.newPassword = 'Use at least 6 characters.'
      if (!errors.newPassword && s.newPassword !== s.confirmPassword) errors.confirmPassword = "The passwords don't match."
      this.errors = errors
      if (Object.keys(errors).length) return

      this.saving = 'password'
      try {
        await axios.put(API_URL + '/provider/change-password', {
          currentPassword: s.currentPassword,
          newPassword: s.newPassword
        }, this.getAuthHeaders())
        this.securityData = { currentPassword: '', newPassword: '', confirmPassword: '' }
        useToastStore().show('Password changed.', 'success')
      } catch (error) {
        console.error('Error changing password:', error)
        const message = errorMessage(error, "We couldn't change your password. Try again.")
        if (error?.response?.data?.message === 'Current password is incorrect') this.errors = { currentPassword: message }
        else useToastStore().show(message, 'error')
      } finally {
        this.saving = ''
      }
    }
  }
}
</script>

<style scoped>
.prof__loading,
.prof {
  display: grid;
  gap: 20px;
  max-width: 880px;
}

.prof {
  margin-top: 20px;
}

.prof__intro {
  margin: -6px 0 16px;
  font-size: var(--cf-text-sm);
}

.prof__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.prof__wide {
  grid-column: 1 / -1;
  min-width: 0;
}

.prof__narrow {
  max-width: 260px;
  margin-top: 16px;
}

.prof__label {
  margin: 16px 0 8px;
}

.prof__pending {
  margin-top: 8px;
}

.prof__error {
  margin: 8px 0 0;
  color: var(--cf-danger);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.prof__save {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  padding: 12px 0;
  background: linear-gradient(to top, var(--cf-surface) 70%, transparent);
}

/* Branding preview */
.brand {
  overflow: hidden;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius);
}

.brand__cover {
  aspect-ratio: 16 / 5;
  background: var(--cf-green-50);
}

.brand__cover-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.brand__cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.brand__row {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  padding: 0 16px 14px;
}

.brand__logo {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 76px;
  height: 76px;
  margin-top: -32px;
  overflow: hidden;
  border: 3px solid var(--cf-white);
  border-radius: 50%;
  background: var(--cf-surface);
  box-shadow: var(--cf-shadow-sm);
  color: var(--cf-muted);
}

.brand__logo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.brand__name {
  display: grid;
  gap: 2px;
  min-width: 0;
  font-size: var(--cf-text-sm);
}

.brand__name strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
  overflow-wrap: anywhere;
}

.brand__name span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.brand__controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 16px;
}

.brand__control {
  display: grid;
  gap: 8px;
  align-content: start;
}

.brand__control .cf-field__hint,
.brand__control .prof__error {
  margin: 0;
}

.brand__btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* Gallery */
.gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 12px;
  margin-bottom: 8px;
}

.gallery__item,
.gallery__add {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: var(--cf-radius-sm);
}

.gallery__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.gallery__remove {
  position: absolute;
  top: 6px;
  right: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 50%;
  background: rgba(17, 24, 39, 0.7);
  color: #fff;
  cursor: pointer;
}

.gallery__remove:hover {
  background: var(--cf-danger);
}

.gallery__add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 2px dashed var(--cf-border);
  background: var(--cf-white);
  color: var(--cf-muted);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.gallery__add:hover {
  border-color: var(--cf-green-600);
  color: var(--cf-green-700);
}

.gallery__remove:focus-visible,
.gallery__add:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

/* Service area choice */
.choice {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  border: 0;
}

.choice__card,
.notify__item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  cursor: pointer;
}

.choice__card input {
  position: absolute;
  opacity: 0;
}

.choice__card span,
.notify__item span {
  display: grid;
  gap: 2px;
}

.choice__card strong,
.notify__item strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
}

.choice__card small,
.notify__item small {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.choice__card--on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
}

.choice__card:focus-within {
  box-shadow: var(--cf-focus);
}

.states {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 8px;
}

.states__item,
.hours__day {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  cursor: pointer;
}

.states__item {
  padding: 8px 10px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius-sm);
}

.states input,
.hours input[type='checkbox'],
.notify input {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  accent-color: var(--cf-green-600);
}

/* Opening hours */
.hours {
  display: grid;
  gap: 4px;
}

.hours__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-height: 52px;
  padding: 6px 10px;
  border-radius: var(--cf-radius-sm);
}

.hours__row:nth-child(odd) {
  background: var(--cf-surface);
}

.hours__day {
  min-width: 130px;
  color: var(--cf-ink);
  font-weight: 600;
}

.hours__row--off .hours__day {
  color: var(--cf-muted);
}

.hours__times {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hours__time {
  width: 130px;
  min-height: 40px;
  padding: 6px 10px;
}

.hours__closed {
  font-size: var(--cf-text-sm);
}

/* Documents */
.docs {
  display: grid;
  gap: 10px;
}

.docs__item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius);
}

.docs__icon,
.qr__preview {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
}

.docs__icon {
  width: 44px;
  height: 44px;
}

.docs__body {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
  font-size: var(--cf-text-sm);
}

.docs__body strong {
  color: var(--cf-ink);
}

.docs__badge {
  justify-self: start;
  margin-top: 4px;
}

/* Banking */
.qr {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--cf-border-soft);
}

.qr__preview {
  width: 96px;
  height: 96px;
  overflow: hidden;
  border: 1px solid var(--cf-border-soft);
  background: var(--cf-surface);
  color: var(--cf-muted);
}

.qr__preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.qr__body {
  display: grid;
  gap: 6px;
  min-width: 0;
  font-size: var(--cf-text-sm);
}

.qr__body strong {
  color: var(--cf-ink);
}

.qr__body > span {
  overflow-wrap: anywhere;
}

.qr__body .cf-field__hint,
.qr__body .prof__error {
  margin: 0;
}

.notify {
  display: grid;
  gap: 10px;
}

.notify__item {
  align-items: center;
}

@media (max-width: 640px) {
  .prof__grid,
  .brand__controls,
  .choice {
    grid-template-columns: 1fr;
  }

  .docs__item {
    flex-wrap: wrap;
  }

  .docs__item > .ui-btn {
    width: 100%;
  }

  .hours__times {
    width: 100%;
  }

  .hours__time {
    flex: 1;
    width: auto;
    min-width: 0;
  }

  .prof__save > * {
    width: 100%;
  }
}
</style>
