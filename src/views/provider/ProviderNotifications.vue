<!--
  Caterer notifications: new quote requests, accepted or declined quotes, new orders, cancellations and reviews.
-->
<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Notifications</h1>
        <p class="pp-sub">Updates from your customers. Select one to open the page it's about.</p>
      </div>
      <div v-if="store.unreadCount" class="pp-actions">
        <UiButton variant="secondary" @click="store.markAllRead()"><UiIcon name="check" :size="16" /> Mark all as read</UiButton>
      </div>
    </header>

    <UiCard class="notes-card">
      <NotificationList />
    </UiCard>
  </div>
</template>

<script>
import { useNotificationsStore } from '@/stores/notifications'
import NotificationList from '@/components/NotificationList.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiIcon from '@/components/ui/UiIcon.vue'

export default {
  name: 'ProviderNotifications',
  components: { NotificationList, UiButton, UiCard, UiIcon },
  setup() {
    return { store: useNotificationsStore() }
  },
  mounted() {
    this.store.refresh()
  }
}
</script>

<style scoped>
.notes-card {
  max-width: 760px;
  padding: 0;
  overflow: hidden;
}
</style>
