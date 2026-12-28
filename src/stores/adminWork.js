import { defineStore } from 'pinia'
import api from '@/services/api'

// Kept outside the state so resetting the state can never leave a timer running unseen
let pollTimer = null
const tabHidden = () => typeof document !== 'undefined' && document.hidden

// Platform statistics for the super-admin: the sidebar badges and the dashboard numbers.
// Pages call refresh() after approving or rejecting something so the counts stay right.
export const useAdminWorkStore = defineStore('adminWork', {
  state: () => ({
    stats: null,
    loading: false,
    error: ''
  }),
  getters: {
    badges: state => ({
      applications: state.stats?.pendingProviders || 0,
      changeRequests: state.stats?.pendingChangeRequests || 0
    })
  },
  actions: {
    async refresh() {
      if (this.loading) return
      this.loading = true
      try {
        const { data } = await api.get('/admin/statistics')
        this.stats = data
        this.error = ''
      } catch (error) {
        // Keep whatever we had; the dashboard shows the error with a Retry button.
        this.error = error.response?.data?.message || "We couldn't load the platform numbers."
      } finally {
        this.loading = false
      }
    },
    // Re-checks for new applications and change requests while the admin area is open
    startPolling(intervalMs = 60000) {
      if (pollTimer) return
      pollTimer = setInterval(() => {
        if (tabHidden()) return
        this.refresh()
      }, intervalMs)
    },
    stopPolling() {
      clearInterval(pollTimer)
      pollTimer = null
    },
    reset() {
      this.stopPolling()
      this.$reset()
    }
  }
})
