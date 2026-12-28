<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Caterer applications</h1>
        <p class="pp-sub">Check each new caterer's details and documents before they can start selling.</p>
      </div>
    </header>

    <UiTabs v-model="tab" :tabs="tabs" label="Application status" />

    <div class="pp-toolbar">
      <label class="pp-search">
        <span class="cf-sr-only">Search applications</span>
        <UiIcon name="search" :size="16" />
        <input v-model.trim="search" type="search" placeholder="Search business, contact or email" />
      </label>
      <span class="pp-muted">{{ filtered.length }} {{ filtered.length === 1 ? 'caterer' : 'caterers' }}</span>
    </div>

    <UiEmptyState
      v-if="error && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load the applications"
      :message="error"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="pp-table-card apps__loading">
      <UiSkeleton v-for="n in 4" :key="n" height="56px" />
    </div>

    <UiEmptyState
      v-else-if="!filtered.length"
      :icon="search ? 'search' : 'check'"
      :title="search ? 'No caterers match your search' : emptyText.title"
      :message="search ? 'Try a business name, a contact person or an email.' : emptyText.message"
    />

    <div v-else v-fit-table class="pp-table-card">
      <table class="pp-table">
        <thead>
          <tr>
            <th scope="col">Business</th>
            <th scope="col">Contact</th>
            <th scope="col">Applied</th>
            <th scope="col">Documents</th>
            <th scope="col">Status</th>
            <th scope="col"><span class="cf-sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="provider in filtered" :key="provider._id">
            <td data-label="Business">
              <div class="apps__business">
                <UiAvatar :src="logoOf(provider)" :name="provider.businessName || provider.fullName" :size="36" shape="rounded" />
                <span class="pp-strong">{{ provider.businessName || 'Business name missing' }}</span>
              </div>
            </td>
            <td data-label="Contact">
              <div>
                <p>{{ provider.fullName || '—' }}</p>
                <p class="pp-muted">{{ provider.email }}</p>
              </div>
            </td>
            <td data-label="Applied" class="pp-nowrap">{{ formatDate(provider.createdAt) }}</td>
            <td data-label="Documents">{{ documentsText(provider) }}</td>
            <td data-label="Status">
              <UiBadge :tone="statusBadge(provider).tone">{{ statusBadge(provider).label }}</UiBadge>
            </td>
            <td data-label="">
              <UiButton size="sm" :variant="tab === 'pending' ? 'primary' : 'secondary'" @click="openReview(provider)">
                {{ tab === 'pending' ? 'Review' : 'View' }}
              </UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiModal :open="Boolean(selected)" :title="selected ? selected.businessName || 'Caterer application' : ''" width="640px" @close="closeReview">
      <template v-if="selected">
        <div class="apps__status">
          <UiBadge :tone="statusBadge(selected).tone">{{ statusBadge(selected).label }}</UiBadge>
          <span class="pp-muted">Applied {{ formatDate(selected.createdAt) }}</span>
        </div>

        <dl class="pp-details">
          <div><dt>Contact person</dt><dd>{{ selected.fullName || '—' }}</dd></div>
          <div><dt>Email</dt><dd>{{ selected.email }}</dd></div>
          <div><dt>Phone</dt><dd>{{ selected.phone || '—' }}</dd></div>
          <div><dt>Business address</dt><dd>{{ selected.address || '—' }}</dd></div>
          <div v-if="selected.approvalStatus === 'rejected'"><dt>Rejection reason</dt><dd>{{ selected.rejectionReason || '—' }}</dd></div>
        </dl>

        <h3 class="apps__subhead">Documents</h3>
        <p v-if="!selectedDocs.length" class="pp-muted">No documents uploaded.</p>
        <ul v-else class="apps__docs">
          <li v-for="doc in selectedDocs" :key="doc.key">
            <button type="button" class="apps__doc" @click="viewer = { title: doc.label, src: doc.src }">
              <UiIcon name="file-text" :size="16" /> {{ doc.label }}
            </button>
          </li>
        </ul>

        <div v-if="rejecting" class="apps__reject">
          <UiTextarea
            v-model="reason"
            label="Why are you rejecting this application?"
            :rows="3"
            :error="reasonError"
            hint="The caterer sees this, so say what to fix."
          />
        </div>
      </template>

      <template v-if="selected && applicationStatus(selected) === 'pending'" #footer>
        <template v-if="rejecting">
          <UiButton variant="secondary" :disabled="busy" @click="rejecting = false">Back</UiButton>
          <UiButton variant="danger" :loading="busy" @click="reject">Reject application</UiButton>
        </template>
        <template v-else>
          <UiButton variant="danger" :disabled="busy" @click="startReject">Reject</UiButton>
          <UiButton :loading="busy" @click="approve">Approve caterer</UiButton>
        </template>
      </template>
    </UiModal>

    <DocumentViewer :open="Boolean(viewer)" :title="viewer?.title" :src="viewer?.src" @close="viewer = null" />
  </div>
</template>

<script>
import api, { assetUrl } from '@/services/api'
import { useAdminWorkStore } from '@/stores/adminWork'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { formatDate } from '@/utils/format.js'
import { applicationStatus, providerDocuments, rejectionReasonError } from '@/utils/adminReview.js'
import DocumentViewer from '@/components/admin/DocumentViewer.vue'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const STATUSES = [
  { value: 'pending', label: 'Pending', tone: 'amber' },
  { value: 'approved', label: 'Approved', tone: 'green' },
  { value: 'rejected', label: 'Rejected', tone: 'red' }
]

export default {
  name: 'AdminApplications',
  components: { DocumentViewer, UiAvatar, UiBadge, UiButton, UiEmptyState, UiIcon, UiModal, UiSkeleton, UiTabs, UiTextarea },
  setup() {
    return { work: useAdminWorkStore(), confirm: useConfirmStore(), toast: useToastStore() }
  },
  data() {
    return {
      providers: [],
      loading: false,
      loaded: false,
      error: '',
      search: '',
      selected: null,
      rejecting: false,
      reason: '',
      reasonError: '',
      busy: false,
      viewer: null
    }
  },
  computed: {
    tab: {
      get() {
        const requested = this.$route.query.tab
        return STATUSES.some(status => status.value === requested) ? requested : 'pending'
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, tab: value } })
      }
    },
    tabs() {
      return STATUSES.map(status => ({
        value: status.value,
        label: status.label,
        count: this.loaded ? this.providers.filter(p => applicationStatus(p) === status.value).length : undefined
      }))
    },
    filtered() {
      const needle = this.search.toLowerCase()
      return this.providers
        .filter(provider => applicationStatus(provider) === this.tab)
        .filter(provider => !needle || [provider.businessName, provider.fullName, provider.email]
          .some(value => String(value || '').toLowerCase().includes(needle)))
    },
    emptyText() {
      return {
        pending: { title: 'All caught up', message: 'No caterers are waiting for approval.' },
        approved: { title: 'No approved caterers yet', message: 'Caterers you approve appear here.' },
        rejected: { title: 'No rejected applications', message: 'Applications you reject appear here with the reason.' }
      }[this.tab]
    },
    selectedDocs() {
      return this.selected ? providerDocuments(this.selected) : []
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    formatDate,
    applicationStatus,
    logoOf(provider) {
      return provider.logo ? assetUrl(provider.logo) : ''
    },
    statusBadge(provider) {
      return STATUSES.find(status => status.value === applicationStatus(provider))
    },
    documentsText(provider) {
      const count = providerDocuments(provider).length
      return count ? `${count} uploaded` : 'None'
    },
    async load() {
      this.loading = true
      try {
        const { data } = await api.get('/admin/providers')
        this.providers = Array.isArray(data) ? data : []
        this.error = ''
        this.loaded = true
      } catch (error) {
        this.error = error.response?.data?.message || "We couldn't load the applications."
        if (this.loaded) this.toast.show(this.error, 'error')
      } finally {
        this.loading = false
      }
    },
    openReview(provider) {
      this.selected = provider
      this.rejecting = false
      this.reason = ''
      this.reasonError = ''
    },
    closeReview() {
      if (this.busy) return
      this.selected = null
    },
    startReject() {
      this.rejecting = true
      this.reasonError = ''
    },
    async approve() {
      const provider = this.selected
      const name = provider.businessName || 'this caterer'
      const ok = await this.confirm.ask({
        title: `Approve ${name}?`,
        message: 'They can sign in and start selling straight away.',
        confirmLabel: 'Approve'
      })
      if (!ok) return
      this.busy = true
      try {
        await api.put(`/admin/providers/${provider._id}/approve`)
        this.toast.show(`${name} is approved and can start selling.`, 'success')
        this.busy = false
        this.selected = null
        await Promise.all([this.load(), this.work.refresh()])
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't approve this caterer. Try again.", 'error')
      } finally {
        this.busy = false
      }
    },
    async reject() {
      this.reasonError = rejectionReasonError(this.reason)
      if (this.reasonError) return
      const provider = this.selected
      const name = provider.businessName || 'this caterer'
      this.busy = true
      try {
        await api.put(`/admin/providers/${provider._id}/reject`, { reason: this.reason.trim() })
        this.toast.show(`${name}'s application was rejected.`, 'success')
        this.busy = false
        this.selected = null
        await Promise.all([this.load(), this.work.refresh()])
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't reject this application. Try again.", 'error')
      } finally {
        this.busy = false
      }
    }
  }
}
</script>

<style scoped>
.apps__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.apps__business {
  display: flex;
  align-items: center;
  gap: 10px;
}

.apps__status {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}

.apps__subhead {
  margin: 20px 0 8px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.apps__docs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  list-style: none;
}

.apps__doc {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-pill);
  background: var(--cf-white);
  color: var(--cf-ink);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.apps__doc:hover {
  border-color: var(--cf-green-600);
  color: var(--cf-green-700);
}

.apps__doc:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.apps__reject {
  margin-top: 20px;
}
</style>
