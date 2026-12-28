import { defineStore } from 'pinia'

// A styled replacement for window.confirm(): `await useConfirmStore().ask({...})` resolves true or false.
// UiConfirmHost renders the dialog; only one question is open at a time.
let resolver = null

export const useConfirmStore = defineStore('confirm', {
  state: () => ({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    tone: 'primary'
  }),
  actions: {
    ask({ title, message = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'primary' } = {}) {
      if (resolver) resolver(false)
      Object.assign(this, { open: true, title, message, confirmLabel, cancelLabel, tone })
      return new Promise(resolve => {
        resolver = resolve
      })
    },
    answer(result) {
      const resolve = resolver
      resolver = null
      this.open = false
      if (resolve) resolve(result === true)
    }
  }
})
