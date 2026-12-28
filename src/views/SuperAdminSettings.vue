<template>
  <div class="admin-container">
    <Navbar />

    <div class="main-content">
      <header class="page-header">
        <div class="header-content">
          <h1>System Settings</h1>
          <p>Configure platform behavior and manage system maintenance.</p>
        </div>
      </header>

      <div class="settings-grid">

        <!-- Platform Status Card -->
        <div class="settings-card status-card">
          <div class="card-header">
            <h3>Platform Status</h3>
            <span class="status-badge live">System Operational</span>
          </div>
          <div class="card-body">
            <div class="info-row">
              <span class="label">Version</span>
              <span class="value">v1.2.0 (Local)</span>
            </div>
            <div class="info-row">
              <span class="label">Environment</span>
              <span class="value">Local Development</span>
            </div>
            <div class="info-row">
              <span class="label">Database Status</span>
              <span :class="['value', serverOnline ? 'success' : 'error']">{{ serverOnline === null ? 'Checking...' : (serverOnline ? 'Connected (Local MongoDB)' : 'Server unreachable') }}</span>
            </div>
             <div class="info-row">
              <span class="label">Server Time</span>
              <span class="value">{{ currentTime }}</span>
            </div>
          </div>
        </div>

        <!-- Configuration Card -->
        <div class="settings-card">
          <div class="card-header">
            <h3>Configuration</h3>
            <p>Manage access control and features</p>
          </div>
          <div class="card-body">

            <div class="setting-item">
              <div class="setting-info">
                <h4>Maintenance Mode</h4>
                <p>Prevent users from accessing the platform during updates.</p>
              </div>
              <label class="switch">
                <input type="checkbox" v-model="config.maintenanceMode" @change="saveConfig">
                <span class="slider round"></span>
              </label>
            </div>

            <div class="setting-item">
              <div class="setting-info">
                <h4>User Registration</h4>
                <p>Allow new customers to create accounts.</p>
              </div>
              <label class="switch">
                <input type="checkbox" v-model="config.registrationEnabled" @change="saveConfig">
                <span class="slider round"></span>
              </label>
            </div>

             <div class="setting-item">
              <div class="setting-info">
                <h4>Provider Registration</h4>
                <p>Allow new catering providers to sign up.</p>
              </div>
              <label class="switch">
                <input type="checkbox" v-model="config.providerRegistrationEnabled" @change="saveConfig">
                <span class="slider round"></span>
              </label>
            </div>

          </div>
        </div>

        <!-- Data Management Card -->
        <div class="settings-card">
          <div class="card-header">
             <h3>Data & System</h3>
             <p>Perform administrative actions</p>
          </div>
          <div class="card-body actions-body">
            <div class="action-row">
              <div class="action-info">
                <h4>Clean Up Stale Data</h4>
                <p>Clear expired password-reset tokens and login logs older than 30 days.</p>
              </div>
              <button class="btn-action secondary" @click="clearCache" :disabled="cleaningUp">
                 <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                 {{ cleaningUp ? 'Cleaning...' : 'Clean Up' }}
              </button>
            </div>

             <div class="action-row">
              <div class="action-info">
                <h4>Export User Data</h4>
                <p>Download a CSV of all customer and provider accounts.</p>
              </div>
              <button class="btn-action primary" @click="exportData">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                Export CSV
              </button>
            </div>

             <div class="action-row danger">
              <div class="action-info">
                <h4>Login Logs</h4>
                <p>View recent successful and failed sign-in attempts.</p>
              </div>
              <button class="btn-action outline" @click="viewLogs">
                View Logs
              </button>
            </div>

          </div>
        </div>

      </div>

    </div>

    <!-- Login Logs Modal -->
    <div v-if="showLogs" class="logs-overlay" @click.self="showLogs = false">
      <div class="logs-modal">
        <div class="logs-header">
          <h3>Login Logs</h3>
          <button class="logs-close" @click="showLogs = false">&times;</button>
        </div>
        <div class="logs-body">
          <p v-if="logsLoading" class="logs-empty">Loading...</p>
          <p v-else-if="logs.length === 0" class="logs-empty">No login attempts recorded yet.</p>
          <table v-else class="logs-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Email</th>
                <th>Role</th>
                <th>Result</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="log in logs" :key="log._id">
                <td>{{ new Date(log.createdAt).toLocaleString() }}</td>
                <td>{{ log.email || '-' }}</td>
                <td>{{ log.role || '-' }}</td>
                <td>
                  <span :class="['log-result', log.success ? 'ok' : 'fail']">{{ log.success ? 'Success' : (log.reason || 'Failed') }}</span>
                </td>
                <td>{{ log.ip || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Toast Notification -->
    <div v-if="showToast" class="toast-notification">
      {{ toastMessage }}
    </div>
  </div>
</template>

<script>
import api from '@/services/api'
import Navbar from '@/components/Navbar.vue'

export default {
  name: 'SuperAdminSettings',
  components: {
    Navbar
  },
  data() {
    return {
      config: {
        maintenanceMode: false,
        registrationEnabled: true,
        providerRegistrationEnabled: true
      },
      currentTime: '',
      timer: null,
      showToast: false,
      toastMessage: 'Settings Saved Successfully',
      serverOnline: null,
      cleaningUp: false,
      showLogs: false,
      logsLoading: false,
      logs: []
    }
  },
  mounted() {
    this.loadConfig()
    this.startClock()
    this.checkServer()
  },
  beforeUnmount() {
    if (this.timer) clearInterval(this.timer)
  },
  methods: {
    startClock() {
      this.updateTime()
      this.timer = setInterval(this.updateTime, 1000)
    },
    updateTime() {
      this.currentTime = new Date().toLocaleTimeString()
    },
    async loadConfig() {
      try {
        const response = await api.get('/admin/config')
        if (response.data) {
          this.config = { ...this.config, ...response.data }
        }
      } catch (error) {
        console.error('Error loading config:', error)
      }
    },
    async checkServer() {
      try {
        await api.get('/health')
        this.serverOnline = true
      } catch (error) {
        this.serverOnline = false
      }
    },
    toast(message) {
      this.toastMessage = message
      this.showToast = true
      setTimeout(() => {
        this.showToast = false
      }, 3000)
    },
    async saveConfig() {
      try {
        const response = await api.put('/admin/config', this.config)
        if (response.data?.config) {
          this.config = { ...this.config, ...response.data.config }
        }
        this.toast('Settings Saved Successfully')
      } catch (error) {
        console.error('Error saving config:', error)
        alert(error.response?.data?.message || 'Failed to save settings')
        await this.loadConfig()
      }
    },
    async clearCache() {
      if (!confirm('Clear expired password-reset tokens and login logs older than 30 days?')) return
      this.cleaningUp = true
      try {
        const { data } = await api.post('/admin/maintenance/cleanup')
        this.toast(`Cleanup complete: ${data.expiredResetTokensCleared} expired tokens, ${data.oldLogsDeleted} old logs removed`)
      } catch (error) {
        console.error('Error running cleanup:', error)
        alert(error.response?.data?.message || 'Cleanup failed')
      } finally {
        this.cleaningUp = false
      }
    },
    async exportData() {
      try {
        const { data: users } = await api.get('/admin/users')
        const columns = ['fullName', 'username', 'email', 'phone', 'role', 'businessName', 'approvalStatus', 'isActive', 'createdAt']
        // Quote every cell; neutralise values that spreadsheet apps would run as formulas
        const cell = (value) => {
          let text = value === undefined || value === null ? '' : String(value)
          if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
          return `"${text.replace(/"/g, '""')}"`
        }
        const rows = [columns.join(','), ...users.map(user => columns.map(col => cell(user[col])).join(','))]
        const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `users-${new Date().toISOString().slice(0, 10)}.csv`
        document.body.appendChild(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(url)
        this.toast(`Exported ${users.length} users`)
      } catch (error) {
        console.error('Error exporting users:', error)
        alert(error.response?.data?.message || 'Failed to export users')
      }
    },
    async viewLogs() {
      this.showLogs = true
      this.logsLoading = true
      try {
        const { data } = await api.get('/admin/logs', { params: { limit: 200 } })
        this.logs = data
      } catch (error) {
        console.error('Error loading logs:', error)
        this.logs = []
        alert(error.response?.data?.message || 'Failed to load logs')
      } finally {
        this.logsLoading = false
      }
    }
  }
}
</script>

<style scoped>
.value.error {
  color: #dc2626;
}

.logs-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.logs-modal {
  background: #fff;
  border-radius: 16px;
  width: 100%;
  max-width: 900px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25);
}

.logs-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px;
  border-bottom: 1px solid #e2e8f0;
}

.logs-header h3 {
  margin: 0;
  font-size: 18px;
  color: #0f172a;
}

.logs-close {
  border: none;
  background: none;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  color: #64748b;
}

.logs-body {
  overflow: auto;
  padding: 8px 24px 24px;
}

.logs-empty {
  color: #64748b;
  text-align: center;
  padding: 32px 0;
}

.logs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.logs-table th,
.logs-table td {
  text-align: left;
  padding: 10px 8px;
  border-bottom: 1px solid #f1f5f9;
  white-space: nowrap;
}

.logs-table th {
  color: #64748b;
  font-weight: 600;
  position: sticky;
  top: 0;
  background: #fff;
}

.log-result {
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 600;
  font-size: 12px;
}

.log-result.ok {
  background: #dcfce7;
  color: #166534;
}

.log-result.fail {
  background: #fee2e2;
  color: #991b1b;
}

/* Layout */
.admin-container {
  display: flex;
  min-height: 100vh;
  background-color: #f8fafc;
  font-family: 'Inter', sans-serif;
}

.main-content {
  flex: 1;
  margin-left: 260px;
  padding: 32px 40px;
}

/* Header */
.page-header {
  margin-bottom: 32px;
}

.header-content h1 {
  font-size: 28px;
  font-weight: 700;
  color: #0f172a;
  margin-bottom: 8px;
  letter-spacing: -0.5px;
}

.header-content p {
  color: #64748b;
  font-size: 15px;
}

/* Grid */
.settings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
  gap: 24px;
}

.settings-card {
  background: white;
  border-radius: 16px;
  border: 1px solid #e2e8f0;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
  overflow: hidden;
}

.card-header {
  padding: 24px;
  border-bottom: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.card-header h3 {
  font-size: 18px;
  font-weight: 600;
  color: #0f172a;
  margin: 0;
}

.card-header p {
  margin: 4px 0 0;
  font-size: 13px;
  color: #64748b;
}

.card-body {
  padding: 24px;
}

/* Status Card */
.status-badge {
  padding: 6px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
}

.status-badge.live {
  background: #f0fdf4;
  color: #15803d;
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-badge.live::before {
  content: '';
  width: 6px;
  height: 6px;
  background: #15803d;
  border-radius: 50%;
  box-shadow: 0 0 0 2px #bbf7d0;
}

.info-row {
  display: flex;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid #f8fafc;
}

.info-row:last-child {
  border-bottom: none;
}

.info-row .label {
  color: #64748b;
  font-weight: 500;
  font-size: 14px;
}

.info-row .value {
  color: #0f172a;
  font-weight: 600;
  font-size: 14px;
}

.value.success {
  color: #15803d;
}

/* Toggle Switches */
.setting-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 0;
  border-bottom: 1px solid #f1f5f9;
}

.setting-item:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.setting-item:first-child {
  padding-top: 0;
}

.setting-info h4 {
  margin: 0 0 4px 0;
  font-size: 15px;
  color: #334155;
}

.setting-info p {
  margin: 0;
  font-size: 13px;
  color: #94a3b8;
}

/* Toggle Switch CSS */
.switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #cbd5e1;
  transition: .4s;
}

.slider:before {
  position: absolute;
  content: "";
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: .4s;
}

input:checked + .slider {
  background-color: #3b82f6;
}

input:focus + .slider {
  box-shadow: 0 0 1px #3b82f6;
}

input:checked + .slider:before {
  transform: translateX(20px);
}

.slider.round {
  border-radius: 34px;
}

.slider.round:before {
  border-radius: 50%;
}

/* Actions */
.action-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.action-row:last-child {
  margin-bottom: 0;
}

.action-info h4 {
  font-size: 14px;
  margin: 0 0 2px 0;
  color: #334155;
}

.action-info p {
  font-size: 12px;
  color: #64748b;
  margin: 0;
}

.btn-action {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: all 0.2s;
}

.btn-action.primary {
  background: #0f172a;
  color: white;
}

.btn-action.primary:hover {
  background: #1e293b;
}

.btn-action.secondary {
  background: white;
  border: 1px solid #e2e8f0;
  color: #475569;
}

.btn-action.secondary:hover {
  background: #f8fafc;
  border-color: #cbd5e1;
}

.btn-action.outline {
  background: white;
  border: 1px dashed #cbd5e1;
  color: #64748b;
}

/* Toast */
.toast-notification {
  position: fixed;
  bottom: 32px;
  right: 32px;
  background: #0f172a;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
  animation: slideIn 0.3s ease-out;
  z-index: 100;
}

@keyframes slideIn {
  from { transform: translateY(100%); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

@media (max-width: 768px) {
  .main-content { margin-left: 0; padding: 20px; }
  .settings-grid { grid-template-columns: 1fr; }
}
</style>
