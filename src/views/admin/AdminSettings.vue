<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Settings</h1>
        <p class="pp-sub">Who can use CaterFlow, plus housekeeping and exports.</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" to="/superadmin/sign-ins">
          <UiIcon name="shield" :size="16" /> Sign-in activity
        </UiButton>
      </div>
    </header>

    <div class="pp-grid-main">
      <div class="set__col">
        <UiCard>
          <h2 class="pp-section-title">Access</h2>

          <UiEmptyState
            v-if="configError && !config"
            icon="alert"
            tone="error"
            title="We couldn't load the settings"
            :message="configError"
          >
            <UiButton :loading="configLoading" @click="loadConfig">Retry</UiButton>
          </UiEmptyState>

          <div v-else-if="!config" class="set__loading">
            <UiSkeleton v-for="n in 3" :key="n" height="52px" />
          </div>

          <ul v-else class="set__list">
            <li v-for="item in SWITCHES" :key="item.key" class="set__row">
              <div class="set__info">
                <p :id="`set-${item.key}`" class="pp-strong">{{ item.label }}</p>
                <p class="pp-muted">{{ item.hint }}</p>
              </div>
              <label class="set__switch">
                <input
                  type="checkbox"
                  role="switch"
                  :checked="config[item.key]"
                  :disabled="savingKey === item.key"
                  :aria-labelledby="`set-${item.key}`"
                  @change="save(item, $event.target.checked)"
                />
                <span class="set__track" aria-hidden="true"></span>
              </label>
            </li>
          </ul>
        </UiCard>

        <UiCard>
          <h2 class="pp-section-title">Data</h2>
          <ul class="set__list">
            <li class="set__row set__row--action">
              <div class="set__info">
                <p class="pp-strong">Export users</p>
                <p class="pp-muted">Download a CSV of every customer and caterer account.</p>
              </div>
              <UiButton variant="secondary" :loading="exporting" @click="exportUsers">
                <UiIcon name="download" :size="16" /> Export CSV
              </UiButton>
            </li>
            <li class="set__row set__row--action">
              <div class="set__info">
                <p class="pp-strong">Clean up old data</p>
                <p class="pp-muted">Clear expired password-reset links and sign-in records older than 30 days.</p>
              </div>
              <UiButton variant="secondary" :loading="cleaning" @click="cleanUp">Clean up</UiButton>
            </li>
          </ul>
        </UiCard>
      </div>

      <UiCard>
        <h2 class="pp-section-title">Platform status</h2>
        <dl class="pp-details">
          <div>
            <dt>Server</dt>
            <dd>
              <UiBadge v-if="serverOnline === null" tone="gray">Checking…</UiBadge>
              <UiBadge v-else :tone="serverOnline ? 'green' : 'red'">{{ serverOnline ? 'Online' : 'Unreachable' }}</UiBadge>
            </dd>
          </div>
          <div><dt>Environment</dt><dd>{{ environment }}</dd></div>
          <div><dt>Local time</dt><dd>{{ now }}</dd></div>
        </dl>
        <UiButton v-if="serverOnline === false" class="set__recheck" size="sm" variant="secondary" @click="checkServer">Check again</UiButton>
      </UiCard>
    </div>
  </div>
</template>

<script>
import api from '@/services/api'
import { useConfirmStore } from '@/stores/confirm'
import { useToastStore } from '@/stores/toast'
import { csvFilename, usersCsv } from '@/utils/adminPeople.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const SWITCHES = [
  { key: 'maintenanceMode', label: 'Maintenance mode', hint: 'Only admins can use CaterFlow while you make changes.', on: 'Maintenance mode is on.', off: 'Maintenance mode is off.' },
  { key: 'registrationEnabled', label: 'Customer sign-ups', hint: 'Let new customers create accounts.', on: 'Customers can sign up again.', off: 'Customer sign-ups are paused.' },
  { key: 'providerRegistrationEnabled', label: 'Caterer sign-ups', hint: 'Let new caterers apply to sell on CaterFlow.', on: 'Caterers can apply again.', off: 'Caterer sign-ups are paused.' }
]

const clock = () => new Date().toLocaleTimeString()

export default {
  name: 'AdminSettings',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiSkeleton },
  setup() {
    return { confirm: useConfirmStore(), toast: useToastStore() }
  },
  data() {
    return {
      SWITCHES,
      config: null,
      configLoading: false,
      configError: '',
      savingKey: '',
      serverOnline: null,
      now: clock(),
      timer: null,
      exporting: false,
      cleaning: false
    }
  },
  computed: {
    environment() {
      return import.meta.env.DEV ? 'Development' : 'Production'
    }
  },
  mounted() {
    this.loadConfig()
    this.checkServer()
    this.timer = setInterval(() => { this.now = clock() }, 1000)
  },
  beforeUnmount() {
    clearInterval(this.timer)
  },
  methods: {
    async loadConfig() {
      this.configLoading = true
      try {
        const { data } = await api.get('/admin/config')
        this.config = { ...data }
        this.configError = ''
      } catch (error) {
        this.configError = error.response?.data?.message || "We couldn't load the settings."
      } finally {
        this.configLoading = false
      }
    },
    async checkServer() {
      this.serverOnline = null
      try {
        await api.get('/health')
        this.serverOnline = true
      } catch {
        this.serverOnline = false
      }
    },
    // Saves one switch as soon as it changes; puts it back if the save fails
    async save(item, value) {
      const previous = this.config[item.key]
      this.config[item.key] = value
      this.savingKey = item.key
      try {
        const { data } = await api.put('/admin/config', { [item.key]: value })
        if (data?.config) this.config = { ...this.config, ...data.config }
        this.toast.show(value ? item.on : item.off, 'success')
      } catch (error) {
        this.config[item.key] = previous
        this.toast.show(error.response?.data?.message || "We couldn't save that setting. Try again.", 'error')
      } finally {
        this.savingKey = ''
      }
    },
    async exportUsers() {
      this.exporting = true
      try {
        const { data } = await api.get('/admin/users')
        const users = Array.isArray(data) ? data : []
        const url = URL.createObjectURL(new Blob([usersCsv(users)], { type: 'text/csv;charset=utf-8;' }))
        const link = document.createElement('a')
        link.href = url
        link.download = csvFilename()
        document.body.appendChild(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(url)
        this.toast.show(`Exported ${users.length} ${users.length === 1 ? 'user' : 'users'}.`, 'success')
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't export the users. Try again.", 'error')
      } finally {
        this.exporting = false
      }
    },
    async cleanUp() {
      const ok = await this.confirm.ask({
        title: 'Clean up old data?',
        message: 'Expired password-reset links are cleared and sign-in records older than 30 days are deleted. This cannot be undone.',
        confirmLabel: 'Clean up',
        tone: 'danger'
      })
      if (!ok) return
      this.cleaning = true
      try {
        const { data } = await api.post('/admin/maintenance/cleanup')
        this.toast.show(`Cleaned up ${data.expiredResetTokensCleared} expired reset links and ${data.oldLogsDeleted} old sign-in records.`, 'success')
      } catch (error) {
        this.toast.show(error.response?.data?.message || "We couldn't clean up. Try again.", 'error')
      } finally {
        this.cleaning = false
      }
    }
  }
}
</script>

<style scoped>
.set__col {
  display: grid;
  align-content: start;
  gap: 16px;
}

.set__loading {
  display: grid;
  gap: 10px;
}

.set__list {
  list-style: none;
}

.set__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid var(--cf-border-soft);
}

.set__row:first-child {
  border-top: 0;
}

.set__info {
  flex: 1;
  min-width: 0;
}

.set__switch {
  position: relative;
  flex: none;
  width: 44px;
  height: 24px;
  cursor: pointer;
}

.set__switch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}

.set__track {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: var(--cf-muted);
  transition: background 0.15s;
}

.set__track::after {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--cf-white);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.25);
  content: '';
  transition: transform 0.15s;
}

.set__switch input:checked + .set__track {
  background: var(--cf-green-600);
}

.set__switch input:checked + .set__track::after {
  transform: translateX(20px);
}

.set__switch input:focus-visible + .set__track {
  box-shadow: var(--cf-focus);
}

.set__switch input:disabled + .set__track {
  opacity: 0.6;
}

.set__recheck {
  margin-top: 14px;
}

@media (max-width: 767px) {
  .set__row--action {
    flex-wrap: wrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .set__track,
  .set__track::after {
    transition: none;
  }
}
</style>
