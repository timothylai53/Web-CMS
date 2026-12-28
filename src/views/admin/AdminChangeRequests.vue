<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Change requests</h1>
        <p class="pp-sub">Live caterers asking to change their business name, bank account or documents.</p>
      </div>
    </header>

    <UiEmptyState
      v-if="error && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load the change requests"
      :message="error"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="changes">
      <UiSkeleton v-for="n in 2" :key="n" height="180px" />
    </div>

    <UiEmptyState
      v-else-if="!requests.length"
      icon="check"
      title="No change requests"
      message="When a caterer edits their business name, bank account or documents, it waits here for you."
    />

    <div v-else class="changes">
      <UiCard v-for="request in requests" :key="request.provider._id">
        <div class="changes__head">
          <div class="pp-list__main">
            <UiAvatar :src="logoOf(request.provider)" :name="request.provider.businessName" :size="40" shape="rounded" />
            <div>
              <h2 class="changes__name">{{ request.provider.businessName || 'Caterer' }}</h2>
              <p class="pp-muted">{{ request.provider.fullName || '—' }} · {{ request.provider.email }}</p>
            </div>
          </div>
          <div class="changes__all">
            <UiButton size="sm" variant="danger" :disabled="isBusy(request.provider)" @click="review(request.provider, false)">Reject all</UiButton>
            <UiButton size="sm" :loading="busyKey === `${request.provider._id}:all`" :disabled="isBusy(request.provider)" @click="review(request.provider, true)">Approve all</UiButton>
          </div>
        </div>

        <ul class="changes__list">
          <li v-for="change in request.changes" :key="change.field" class="changes__row">
            <div class="changes__what">
              <p class="changes__label">{{ change.label }}</p>
              <div v-if="change.isDocument" class="changes__docs">
                <button v-if="change.current" type="button" class="pp-text-button" @click="viewer = { title: `${change.label} (current)`, src: change.current }">View current</button>
                <span v-else class="pp-muted">No current file</span>
                <UiIcon name="chevron-right" :size="14" class="changes__arrow" />
                <button v-if="change.requested" type="button" class="pp-text-button" @click="viewer = { title: `${change.label} (new)`, src: change.requested }">View new</button>
                <span v-else class="pp-muted">No new file</span>
              </div>
              <p v-else class="changes__values">
                <span class="changes__old">{{ change.current || 'Not set' }}</span>
                <UiIcon name="chevron-right" :size="14" class="changes__arrow" />
                <span class="changes__new">{{ change.requested || 'Not set' }}</span>
              </p>
            </div>
            <div class="pp-row-actions changes__actions">
              <UiButton size="sm" :loading="busyKey === `${request.provider._id}:${change.field}`" :disabled="isBusy(request.provider)" @click="review(request.provider, true, change)">Approve</UiButton>
              <UiButton size="sm" variant="danger" :disabled="isBusy(request.provider)" @click="review(request.provider, false, change)">Reject</UiButton>
            </div>
          </li>
        </ul>
      </UiCard>
    </div>

    <DocumentViewer :open="Boolean(viewer)" :title="viewer?.title" :src="viewer?.src" @close="viewer = null" />
  </div>
</template>

<script>
import api, { assetUrl } from '@/services/api'
import { useAdminWorkStore } from '@/stores/adminWork'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { applicationStatus, hasPendingChanges, pendingChangesOf } from '@/utils/adminReview.js'
import DocumentViewer from '@/components/admin/DocumentViewer.vue'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

export default {
  name: 'AdminChangeRequests',
  components: { DocumentViewer, UiAvatar, UiButton, UiCard, UiEmptyState, UiIcon, UiSkeleton },
  setup() {
    return { work: useAdminWorkStore(), confirm: useConfirmStore(), toast: useToastStore() }
  },
  data() {
    return { providers: [], loading: false, loaded: false, error: '', busyKey: '', viewer: null }
  },
  computed: {
    // Same rule as the server's count: approved caterers with at least one pending change
    requests() {
      return this.providers
        .filter(provider => applicationStatus(provider) === 'approved' && hasPendingChanges(provider))
        .map(provider => ({ provider, changes: pendingChangesOf(provider) }))
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    logoOf(provider) {
      return provider.logo ? assetUrl(provider.logo) : ''
    },
    isBusy(provider) {
      return this.busyKey.startsWith(`${provider._id}:`)
    },
    async load() {
      this.loading = true
      try {
        const { data } = await api.get('/admin/providers')
        this.providers = Array.isArray(data) ? data : []
        this.error = ''
        this.loaded = true
      } catch (error) {
        this.error = error.response?.data?.message || "We couldn't load the change requests."
        if (this.loaded) this.toast.show(this.error, 'error')
      } finally {
        this.loading = false
      }
    },
    // approve or reject one change, or every pending change when `change` is left out
    async review(provider, approve, change) {
      const name = provider.businessName || 'this caterer'
      const what = change ? change.label.toLowerCase() : 'all pending changes'
      if (!approve) {
        const ok = await this.confirm.ask({
          title: `Reject ${what}?`,
          message: `${name} keeps their current details and can submit the change again.`,
          confirmLabel: 'Reject',
          tone: 'danger'
        })
        if (!ok) return
      }
      this.busyKey = `${provider._id}:${change ? change.field : 'all'}`
      try {
        await api.put(
          `/admin/providers/${provider._id}/pending-changes/${approve ? 'approve' : 'reject'}`,
          change ? { fields: [change.field] } : {}
        )
        this.toast.show(`${change ? change.label : 'Changes'} for ${name} ${approve ? 'approved' : 'rejected'}.`, 'success')
        await Promise.all([this.load(), this.work.refresh()])
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't update this change. Try again.", 'error')
      } finally {
        this.busyKey = ''
      }
    }
  }
}
</script>

<style scoped>
.changes {
  display: grid;
  gap: 16px;
}

.changes__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--cf-border-soft);
}

.changes__name {
  color: var(--cf-ink);
  font-size: var(--cf-text-md);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.changes__all {
  display: flex;
  gap: 8px;
}

.changes__list {
  list-style: none;
}

.changes__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid var(--cf-border-soft);
}

.changes__row:first-child {
  border-top: 0;
}

.changes__what {
  flex: 1;
  min-width: 0;
}

.changes__label {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.changes__values,
.changes__docs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  font-size: var(--cf-text-sm);
}

.changes__old {
  color: var(--cf-muted);
  text-decoration: line-through;
  overflow-wrap: anywhere;
}

.changes__new {
  color: var(--cf-ink);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.changes__arrow {
  color: var(--cf-muted);
}

.changes__actions {
  flex-direction: row;
  min-width: 0;
}
</style>
