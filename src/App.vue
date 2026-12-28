<template>
  <router-view />
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useToastStore } from '@/stores/toast'
import { SESSION_EXPIRED_EVENT } from '@/utils/session.js'

export default {
  mounted() {
    window.addEventListener(SESSION_EXPIRED_EVENT, this.endSession)
  },
  beforeUnmount() {
    window.removeEventListener(SESSION_EXPIRED_EVENT, this.endSession)
  },
  methods: {
    // The server rejected our token: sign out once and ask the user to sign in again.
    endSession() {
      const authStore = useAuthStore()
      if (!authStore.isAuthenticated) return
      useChatStore().stopPolling()
      authStore.logout()
      useToastStore().show('Your session has ended. Please sign in again.', 'info')
      const route = this.$route
      if (route.meta.requiresAuth) {
        this.$router.push({ path: '/login', query: { redirect: route.fullPath } })
      }
    }
  }
}
</script>
