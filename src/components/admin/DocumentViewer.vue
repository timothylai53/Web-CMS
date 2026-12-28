<template>
  <UiModal :open="open" :title="title" width="860px" @close="$emit('close')">
    <div class="doc">
      <iframe v-if="kind === 'pdf'" :src="url" class="doc__pdf" :title="title"></iframe>
      <img v-else-if="kind === 'image'" :src="url" class="doc__img" :alt="title" />
      <UiEmptyState
        v-else
        icon="file-text"
        title="No preview for this file"
        message="Download it to open it on your computer."
      />
    </div>
    <template #footer>
      <a v-if="url" :href="url" :download="fileName" class="doc__download">
        <UiIcon name="download" :size="16" /> Download
      </a>
      <UiButton variant="secondary" @click="$emit('close')">Close</UiButton>
    </template>
  </UiModal>
</template>

<script>
import { assetUrl } from '@/services/api'
import UiButton from '@/components/ui/UiButton.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiModal from '@/components/ui/UiModal.vue'

// Shows a caterer's uploaded document: stored as a data: URI, or as a file path on older accounts
export default {
  name: 'DocumentViewer',
  components: { UiButton, UiEmptyState, UiIcon, UiModal },
  props: {
    open: { type: Boolean, default: false },
    title: { type: String, default: 'Document' },
    src: { type: String, default: '' }
  },
  emits: ['close'],
  computed: {
    url() {
      if (!this.src) return ''
      return this.src.startsWith('data:') ? this.src : assetUrl(this.src)
    },
    kind() {
      const src = this.src.toLowerCase()
      if (src.startsWith('data:application/pdf') || /\.pdf($|\?)/.test(src)) return 'pdf'
      if (src.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)($|\?)/.test(src)) return 'image'
      return 'other'
    },
    fileName() {
      const ext = { pdf: 'pdf', image: 'png', other: 'bin' }[this.kind]
      return `${this.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'document'}.${ext}`
    }
  }
}
</script>

<style scoped>
.doc {
  display: grid;
  min-height: 200px;
  place-items: center;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
}

.doc__pdf {
  width: 100%;
  height: min(70vh, 720px);
  border: 0;
  border-radius: var(--cf-radius);
}

.doc__img {
  max-width: 100%;
  max-height: 70vh;
  border-radius: var(--cf-radius);
  object-fit: contain;
}

.doc__download {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: auto;
  color: var(--cf-green-700);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.doc__download:hover {
  text-decoration: underline;
}

.doc__download:focus-visible {
  border-radius: 4px;
  outline: none;
  box-shadow: var(--cf-focus);
}
</style>
