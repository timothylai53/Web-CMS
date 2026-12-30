<template>
  <div class="slip" :class="{ 'slip--sent': order.transferSlip }">
    <UiIcon :name="order.transferSlip ? 'check' : 'receipt'" :size="18" class="slip__icon" />
    <p class="slip__text">
      <template v-if="order.transferSlip">
        Transfer slip sent {{ formatDate(order.transferSlip.uploadedAt) }}.
        <a :href="assetUrl(order.transferSlip.url)" target="_blank" rel="noopener" class="slip__link">View</a>
      </template>
      <template v-else>
        Attach your transfer slip so {{ catererName }} can confirm your payment faster.
      </template>
    </p>
    <UiButton size="sm" :variant="order.transferSlip ? 'ghost' : 'secondary'" :loading="uploading" @click="$refs.file.click()">
      <UiIcon name="upload" :size="14" /> {{ order.transferSlip ? 'Replace' : 'Attach slip' }}
    </UiButton>
    <input ref="file" type="file" :accept="accept" class="slip__input" @change="send" />
  </div>
</template>

<script>
import { assetUrl, orderAPI } from '@/services/api'
import { useToastStore } from '@/stores/toast'
import { formatDate } from '@/utils/format.js'
import { SLIP_TYPES, slipFileProblem } from '@/utils/orderActions.js'
import UiButton from '@/components/ui/UiButton.vue'
import UiIcon from '@/components/ui/UiIcon.vue'

// A customer attaches a photo or PDF of their bank transfer for the caterer to check.
export default {
  name: 'TransferSlipUpload',
  components: { UiButton, UiIcon },
  props: {
    order: { type: Object, required: true },
    catererName: { type: String, default: 'the caterer' }
  },
  emits: ['uploaded'],
  data() {
    return { uploading: false, accept: SLIP_TYPES.join(',') }
  },
  methods: {
    assetUrl,
    formatDate,
    async send(event) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      const toast = useToastStore()
      const problem = slipFileProblem(file)
      if (problem) {
        toast.show(problem, 'error')
        return
      }
      this.uploading = true
      try {
        const { data } = await orderAPI.uploadTransferSlip(this.order._id, file)
        this.$emit('uploaded', data.order)
        toast.show(`Slip sent. ${this.catererName} will check it against their bank.`)
      } catch (error) {
        toast.show(error.response?.data?.message || "We couldn't send the slip. Please try again.", 'error')
      } finally {
        this.uploading = false
      }
    }
  }
}
</script>

<style scoped>
.slip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px dashed var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  text-align: left;
}

.slip--sent {
  border-style: solid;
}

.slip__icon {
  color: var(--cf-green-700);
}

.slip__text {
  flex: 1 1 200px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.5;
}

.slip__link {
  color: var(--cf-green-700);
  font-weight: 600;
}

.slip__input {
  display: none;
}
</style>
