import { defineStore } from 'pinia'

let nextId = 1

export const useToastStore = defineStore('toast', {
  state: () => ({
    toasts: []
  }),
  actions: {
    show(message, tone = 'success', ms = 3500) {
      const id = nextId++
      this.toasts.push({ id, message: String(message), tone })
      if (ms > 0) setTimeout(() => this.dismiss(id), ms)
      return id
    },
    dismiss(id) {
      this.toasts = this.toasts.filter(toast => toast.id !== id)
    }
  }
})
