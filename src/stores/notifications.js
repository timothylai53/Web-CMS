import { defineStore } from 'pinia'
import { notificationAPI } from '@/services/api'

const CHECK_EVERY_MS = 60 * 1000

// The notification bell: the newest notifications for the signed-in user, checked every minute
export const useNotificationsStore = defineStore('notifications', {
  state: () => ({
    items: [],
    unreadCount: 0,
    loaded: false,
    timer: null
  }),

  actions: {
    async refresh() {
      try {
        const { data } = await notificationAPI.list()
        this.items = data.notifications || []
        this.unreadCount = data.unreadCount || 0
        this.loaded = true
      } catch (error) {
        // Keep what is shown; the next check tries again
        console.warn('Could not load notifications:', error?.message)
      }
    },

    async markRead(notification) {
      if (!notification || notification.read) return
      notification.read = true
      this.unreadCount = Math.max(0, this.unreadCount - 1)
      try {
        const { data } = await notificationAPI.markRead(notification._id)
        this.unreadCount = data.unreadCount
      } catch (error) {
        console.warn('Could not mark notification read:', error?.message)
      }
    },

    async markAllRead() {
      this.items.forEach(n => { n.read = true })
      this.unreadCount = 0
      try {
        await notificationAPI.markAllRead()
      } catch (error) {
        console.warn('Could not mark notifications read:', error?.message)
      }
    },

    start() {
      if (this.timer) return
      this.refresh()
      this.timer = setInterval(() => this.refresh(), CHECK_EVERY_MS)
    },

    // On sign-out: stop checking and forget this user's notifications
    stop() {
      clearInterval(this.timer)
      this.$reset()
    }
  }
})
