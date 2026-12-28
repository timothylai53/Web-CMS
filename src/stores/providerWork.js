import { defineStore } from 'pinia'
import { catererAPI, orderAPI, quotationAPI } from '@/services/api'
import { actionItems } from '@/utils/providerWork.js'

// The signed-in caterer's orders and quotations, shared by the portal sidebar badges and the dashboard.
// Pages call refresh() after they change an order or quotation so the counts stay right.
export const useProviderWorkStore = defineStore('providerWork', {
  state: () => ({
    orders: [],
    quotations: [],
    loading: false,
    loaded: false,
    error: '',
    // Public summary of the caterer's own shop (logo, rating, reviewCount), or null if not loaded
    shop: null
  }),
  getters: {
    items: state => actionItems(state.orders, state.quotations),
    badges() {
      const count = key => this.items.find(item => item.key === key)?.count || 0
      return {
        orders: count('confirm') + count('verify'),
        quotations: count('quotes')
      }
    }
  },
  actions: {
    async refresh() {
      this.loading = true
      try {
        const [orders, quotations] = await Promise.all([
          orderAPI.getAllOrders(),
          quotationAPI.getAllQuotations()
        ])
        this.orders = Array.isArray(orders.data) ? orders.data : []
        this.quotations = Array.isArray(quotations.data) ? quotations.data : []
        this.error = ''
        this.loaded = true
      } catch (error) {
        // Keep whatever we had; the dashboard shows the error with a Retry button.
        this.error = error.response?.data?.message || "We couldn't load your orders and quotations."
      } finally {
        this.loading = false
      }
    },
    async loadShop(providerId) {
      if (!providerId) return
      try {
        const { data } = await catererAPI.get(providerId)
        this.shop = data
      } catch {
        // The sidebar and dashboard fall back to initials and "New" without it.
        this.shop = null
      }
    },
    reset() {
      this.$reset()
    }
  }
})
