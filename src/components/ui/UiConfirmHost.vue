<template>
  <UiModal :open="confirm.open" :title="confirm.title" width="440px" @close="confirm.answer(false)">
    <p v-if="confirm.message" class="ui-confirm__message">{{ confirm.message }}</p>
    <template #footer>
      <UiButton variant="secondary" @click="confirm.answer(false)">{{ confirm.cancelLabel }}</UiButton>
      <UiButton :variant="confirm.tone === 'danger' ? 'danger' : 'primary'" @click="confirm.answer(true)">
        {{ confirm.confirmLabel }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script>
import { useConfirmStore } from '@/stores/confirm.js'
import UiModal from './UiModal.vue'
import UiButton from './UiButton.vue'

// Renders the question asked through useConfirmStore().ask(). Mount once per layout.
export default {
  name: 'UiConfirmHost',
  components: { UiModal, UiButton },
  setup() {
    return { confirm: useConfirmStore() }
  }
}
</script>

<style scoped>
.ui-confirm__message {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  white-space: pre-line;
}
</style>
