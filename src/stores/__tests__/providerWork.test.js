import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// Each test resolves the API with the data of whichever caterer is "signed in".
let current = { orders: [], quotations: [], shop: null }
let orderCalls = 0
vi.mock('@/services/api', () => ({
  orderAPI: { getAllOrders: () => { orderCalls++; return Promise.resolve({ data: current.orders }) } },
  quotationAPI: { getAllQuotations: () => Promise.resolve({ data: current.quotations }) },
  catererAPI: { get: () => Promise.resolve({ data: current.shop }) }
}))

const { useProviderWorkStore } = await import('../providerWork.js')

describe('providerWork store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('loads the given caterer\'s orders, quotations and shop', async () => {
    current = { orders: [{ _id: 'o1' }], quotations: [{ _id: 'q1' }], shop: { businessName: 'Mak Long' } }
    const work = useProviderWorkStore()
    await work.startFor('provider-a')
    expect(work.orders.map(o => o._id)).toEqual(['o1'])
    expect(work.quotations.map(q => q._id)).toEqual(['q1'])
    expect(work.shop.businessName).toBe('Mak Long')
    expect(work.loaded).toBe(true)
  })

  it('drops the previous caterer\'s data as soon as a different caterer starts', async () => {
    current = { orders: [{ _id: 'a-order', customerName: 'Aisyah' }], quotations: [], shop: { businessName: 'A' } }
    const work = useProviderWorkStore()
    await work.startFor('provider-a')

    current = { orders: [{ _id: 'b-order' }], quotations: [], shop: { businessName: 'B' } }
    const pending = work.startFor('provider-b')
    // Before provider B's data arrives, nothing of provider A is left to render
    expect(work.orders).toEqual([])
    expect(work.shop).toBe(null)
    expect(work.loaded).toBe(false)
    await pending
    expect(work.orders.map(o => o._id)).toEqual(['b-order'])
    expect(work.shop.businessName).toBe('B')
  })

  it('keeps the data while refreshing for the same caterer', async () => {
    current = { orders: [{ _id: 'o1' }], quotations: [], shop: null }
    const work = useProviderWorkStore()
    await work.startFor('provider-a')
    const pending = work.startFor('provider-a')
    expect(work.orders.map(o => o._id)).toEqual(['o1'])
    expect(work.loaded).toBe(true)
    await pending
  })

  describe('polling', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      orderCalls = 0
      current = { orders: [], quotations: [], shop: null }
    })
    afterEach(() => {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    })

    it('refreshes orders and quotations every interval until stopped', async () => {
      const work = useProviderWorkStore()
      work.startPolling(60000)
      await vi.advanceTimersByTimeAsync(60000)
      expect(orderCalls).toBe(1)
      current = { orders: [{ _id: 'new-order', status: 'pending' }], quotations: [], shop: null }
      await vi.advanceTimersByTimeAsync(60000)
      expect(orderCalls).toBe(2)
      expect(work.badges.orders).toBe(1)
      work.stopPolling()
      await vi.advanceTimersByTimeAsync(180000)
      expect(orderCalls).toBe(2)
    })

    it('starts only one timer when called twice', async () => {
      const work = useProviderWorkStore()
      work.startPolling(60000)
      work.startPolling(60000)
      await vi.advanceTimersByTimeAsync(60000)
      expect(orderCalls).toBe(1)
      work.stopPolling()
    })

    it('skips refreshes while the browser tab is hidden', async () => {
      vi.stubGlobal('document', { hidden: true })
      const work = useProviderWorkStore()
      work.startPolling(60000)
      await vi.advanceTimersByTimeAsync(120000)
      expect(orderCalls).toBe(0)
      work.stopPolling()
    })

    it('stops polling when the store is reset at sign-out', async () => {
      const work = useProviderWorkStore()
      work.startPolling(60000)
      work.reset()
      await vi.advanceTimersByTimeAsync(120000)
      expect(orderCalls).toBe(0)
    })
  })
})
