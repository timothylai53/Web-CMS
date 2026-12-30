import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

let failNext = null
vi.mock('@/services/api', () => {
  const reply = (data) => (failNext ? Promise.reject(failNext) : Promise.resolve({ data }))
  return {
    orderAPI: {
      createOrder: (body) => reply({ order: { _id: 'new', ...body } }),
      cancelOrder: (id, reason) => reply({ order: { _id: id, status: 'cancelled', cancellationReason: reason } })
    },
    quotationAPI: {
      createQuotation: (body) => reply({ quotation: { _id: 'q-new', status: 'pending', ...body } })
    }
  }
})

const { useOrdersStore } = await import('../orders.js')
const { useQuotationsStore } = await import('../quotations.js')
const { useToastStore } = await import('../toast.js')

describe('orders store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    failNext = null
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it("an updated order keeps the caterer details the update reply leaves out", () => {
    const store = useOrdersStore()
    store.orders = [{ _id: 'o1', status: 'pending', providerId: { _id: 'p1', businessName: 'Kak Mah' } }]
    store.replaceOrder({ _id: 'o1', status: 'cancelled', providerId: 'p1' })
    expect(store.orders[0]).toMatchObject({ status: 'cancelled', providerId: { businessName: 'Kak Mah' } })
  })

  it('an update for an order not in the list is ignored', () => {
    const store = useOrdersStore()
    store.orders = [{ _id: 'o1', status: 'pending' }]
    store.replaceOrder({ _id: 'other', status: 'cancelled' })
    expect(store.orders).toEqual([{ _id: 'o1', status: 'pending' }])
  })

  it('cancelling swaps in the cancelled order with its reason', async () => {
    const store = useOrdersStore()
    store.orders = [{ _id: 'o1', status: 'pending', providerId: { businessName: 'Kak Mah' } }]
    await store.cancelOrder('o1', 'Event moved')
    expect(store.orders[0]).toMatchObject({ status: 'cancelled', cancellationReason: 'Event moved', providerId: { businessName: 'Kak Mah' } })
  })

  it('a new order goes to the top, and a refusal keeps the server message', async () => {
    const store = useOrdersStore()
    store.orders = [{ _id: 'old' }]
    await store.createOrder({ quotationId: 'q1' })
    expect(store.orders.map(o => o._id)).toEqual(['new', 'old'])

    failNext = { response: { data: { message: 'This quote has expired' } } }
    await expect(store.createOrder({ quotationId: 'q2' })).rejects.toBe(failNext)
    expect(store.error).toBe('This quote has expired')
    expect(store.orders).toHaveLength(2)
  })
})

describe('quotations store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    failNext = null
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('only priced quotes that can still be accepted count as waiting', () => {
    const store = useQuotationsStore()
    const day = 24 * 60 * 60 * 1000
    store.quotations = [
      { _id: 'live', status: 'quoted', validUntil: new Date(Date.now() + day).toISOString() },
      { _id: 'edited', status: 'quotedEdited' },
      { _id: 'stale', status: 'quoted', validUntil: new Date(Date.now() - day).toISOString() },
      { _id: 'asked', status: 'pending' },
      { _id: 'done', status: 'accepted' }
    ]
    expect(store.quotedQuotations.map(q => q._id)).toEqual(['live', 'edited'])
    expect(store.pendingQuotations.map(q => q._id)).toEqual(['asked'])
  })

  it('a refused request keeps the server message and adds nothing', async () => {
    const store = useQuotationsStore()
    failNext = { response: { data: { message: 'Too many quote requests at once. Please wait a minute.' } } }
    await expect(store.submitQuotation({ packageId: 'p1' })).rejects.toBe(failNext)
    expect(store.error).toMatch(/wait a minute/)
    expect(store.quotations).toEqual([])
  })
})

describe('toast store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('a toast goes away by itself, unless it is meant to stay', () => {
    const toast = useToastStore()
    toast.show('Saved')
    const sticky = toast.show('Read this', 'error', 0)
    expect(toast.toasts.map(t => t.message)).toEqual(['Saved', 'Read this'])
    vi.advanceTimersByTime(3500)
    expect(toast.toasts.map(t => t.id)).toEqual([sticky])
    toast.dismiss(sticky)
    expect(toast.toasts).toEqual([])
  })
})
