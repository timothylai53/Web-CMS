<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Users</h1>
        <p class="pp-sub">Every customer and caterer account on CaterFlow.</p>
      </div>
    </header>

    <UiTabs v-model="role" :tabs="tabs" label="Filter users by role" />

    <div class="pp-toolbar">
      <label class="pp-search">
        <span class="cf-sr-only">Search users</span>
        <UiIcon name="search" :size="16" />
        <input v-model="search" type="search" placeholder="Search name, email or business" />
      </label>
      <span class="pp-muted">{{ shown.length }} {{ shown.length === 1 ? 'user' : 'users' }}</span>
    </div>

    <UiEmptyState
      v-if="error && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load the users"
      :message="error"
    >
      <UiButton :loading="loading" @click="load">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="pp-table-card users__loading">
      <UiSkeleton v-for="n in 6" :key="n" height="48px" />
    </div>

    <UiEmptyState
      v-else-if="!shown.length"
      :icon="search ? 'search' : 'users'"
      :title="search ? 'No users match your search' : 'No users here yet'"
      :message="search ? 'Try a name, an email or a business name.' : 'Accounts appear here as soon as people sign up.'"
    />

    <div v-else class="pp-table-card">
      <table class="pp-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Role</th>
            <th scope="col">Status</th>
            <th scope="col">Joined</th>
            <th scope="col"><span class="cf-sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in shown" :key="user._id">
            <td data-label="Name">
              <div class="users__who">
                <UiAvatar :src="user.logo ? assetUrl(user.logo) : ''" :name="nameOf(user)" :size="36" />
                <div class="users__text">
                  <p class="pp-strong">{{ nameOf(user) }}</p>
                  <p class="pp-muted users__email">{{ user.email }}</p>
                </div>
              </div>
            </td>
            <td data-label="Role">
              <div class="users__role">
                <UiBadge :tone="user.role === 'cateringProvider' ? 'blue' : 'gray'">{{ roleLabel(user.role) }}</UiBadge>
                <p v-if="user.role === 'cateringProvider' && user.businessName" class="pp-muted">{{ user.businessName }}</p>
              </div>
            </td>
            <td data-label="Status">
              <UiBadge :tone="user.isActive === false ? 'red' : 'green'">{{ user.isActive === false ? 'Suspended' : 'Active' }}</UiBadge>
            </td>
            <td data-label="Joined" class="pp-nowrap">{{ formatDate(user.createdAt) }}</td>
            <td data-label="">
              <div class="pp-row-actions">
                <UiButton size="sm" variant="secondary" @click="selected = user">View</UiButton>
                <UiButton
                  size="sm"
                  :variant="user.isActive === false ? 'primary' : 'danger'"
                  :loading="busyId === user._id"
                  :disabled="Boolean(busyId)"
                  @click="toggle(user)"
                >
                  {{ user.isActive === false ? 'Reactivate' : 'Suspend' }}
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiModal :open="Boolean(selected)" :title="selected ? nameOf(selected) : ''" width="520px" @close="selected = null">
      <template v-if="selected">
        <div class="users__profile">
          <UiAvatar :src="selected.logo ? assetUrl(selected.logo) : ''" :name="nameOf(selected)" :size="48" />
          <div>
            <p class="pp-strong">{{ selected.email }}</p>
            <div class="users__badges">
              <UiBadge :tone="selected.role === 'cateringProvider' ? 'blue' : 'gray'">{{ roleLabel(selected.role) }}</UiBadge>
              <UiBadge :tone="selected.isActive === false ? 'red' : 'green'">{{ selected.isActive === false ? 'Suspended' : 'Active' }}</UiBadge>
            </div>
          </div>
        </div>
        <dl class="pp-details">
          <div><dt>Username</dt><dd>{{ selected.username || '—' }}</dd></div>
          <div><dt>Phone</dt><dd>{{ selected.phone || '—' }}</dd></div>
          <div><dt>Address</dt><dd>{{ selected.address || '—' }}</dd></div>
          <template v-if="selected.role === 'cateringProvider'">
            <div><dt>Business name</dt><dd>{{ selected.businessName || '—' }}</dd></div>
            <div><dt>Application</dt><dd>{{ applicationLabel(selected) }}</dd></div>
            <div v-if="selected.rejectionReason"><dt>Rejection reason</dt><dd>{{ selected.rejectionReason }}</dd></div>
          </template>
          <div><dt>Joined</dt><dd>{{ formatDate(selected.createdAt) }}</dd></div>
        </dl>
      </template>
      <template #footer>
        <UiButton variant="secondary" @click="selected = null">Close</UiButton>
        <UiButton
          v-if="selected"
          :variant="selected.isActive === false ? 'primary' : 'danger'"
          :loading="busyId === selected._id"
          @click="toggle(selected)"
        >
          {{ selected.isActive === false ? 'Reactivate account' : 'Suspend account' }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import api, { assetUrl } from '@/services/api'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { formatDate } from '@/utils/format.js'
import { applicationStatus } from '@/utils/adminReview.js'
import { filterUsers, roleLabel, ROLE_TABS } from '@/utils/adminPeople.js'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'

const APPLICATION_LABELS = { pending: 'Waiting for review', approved: 'Approved', rejected: 'Rejected' }

export default {
  name: 'AdminUsers',
  components: { UiAvatar, UiBadge, UiButton, UiEmptyState, UiIcon, UiModal, UiSkeleton, UiTabs },
  setup() {
    return { confirm: useConfirmStore(), toast: useToastStore() }
  },
  data() {
    return { users: [], loading: false, loaded: false, error: '', search: '', selected: null, busyId: '' }
  },
  computed: {
    role: {
      get() {
        const requested = this.$route.query.role
        return ROLE_TABS.some(tab => tab.value === requested) ? requested : 'all'
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, role: value === 'all' ? undefined : value } })
      }
    },
    tabs() {
      if (!this.loaded) return ROLE_TABS
      return ROLE_TABS.map(tab => ({ ...tab, count: filterUsers(this.users, { role: tab.value }).length }))
    },
    shown() {
      return filterUsers(this.users, { role: this.role, search: this.search })
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    assetUrl,
    formatDate,
    roleLabel,
    nameOf(user) {
      return user.fullName || user.username || user.email || 'Unnamed user'
    },
    applicationLabel(user) {
      return APPLICATION_LABELS[applicationStatus(user)] || '—'
    },
    async load() {
      this.loading = true
      try {
        const { data } = await api.get('/admin/users')
        this.users = Array.isArray(data) ? data : []
        this.error = ''
        this.loaded = true
        // keep an open dialog in step with the fresh data
        if (this.selected) this.selected = this.users.find(user => user._id === this.selected._id) || null
      } catch (error) {
        this.error = error.response?.data?.message || "We couldn't load the users."
        if (this.loaded) this.toast.show(this.error, 'error')
      } finally {
        this.loading = false
      }
    },
    async toggle(user) {
      const name = this.nameOf(user)
      const suspending = user.isActive !== false
      const ok = await this.confirm.ask(suspending
        ? {
            title: `Suspend ${name}?`,
            message: user.role === 'cateringProvider'
              ? 'They are signed out, their shop disappears from CaterFlow and they cannot sign in until you reactivate them.'
              : 'They are signed out and cannot sign in until you reactivate them.',
            confirmLabel: 'Suspend',
            tone: 'danger'
          }
        : {
            title: `Reactivate ${name}?`,
            message: 'They can sign in to CaterFlow again.',
            confirmLabel: 'Reactivate'
          })
      if (!ok) return
      this.busyId = user._id
      try {
        await api.put(`/admin/users/${user._id}/toggle-status`)
        this.toast.show(`${name} is ${suspending ? 'suspended' : 'active again'}.`, 'success')
        await this.load()
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't change this account's status. Try again.", 'error')
      } finally {
        this.busyId = ''
      }
    }
  }
}
</script>

<style scoped>
.users__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.users__who,
.users__profile {
  display: flex;
  align-items: center;
  gap: 10px;
}

.users__text {
  min-width: 0;
}

.users__email {
  overflow-wrap: anywhere;
}

.users__role {
  display: grid;
  justify-items: start;
  gap: 4px;
}

.users__profile {
  gap: 14px;
  margin-bottom: 18px;
}

.users__badges {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

@media (max-width: 767px) {
  .users__role {
    justify-items: end;
  }
}
</style>
