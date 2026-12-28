import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// Each test sets what GET /admin/statistics answers with (data or an error)
let answer = { data: {} }
let calls = 0
vi.mock('@/services/api', () => ({
  default: {
    get: (url) => {
      calls++
      if (url !== '/admin/statistics') return Promise.reject(new Error(`unexpected ${url}`))
      return answer.error ? Promise.reject(answer.error) : Promise.resolve({ data: answer.data })
    }
  }
}))

const { useAdminWorkStore } = await import('../adminWork.js')

describe('adminWork store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    calls = 0
  })
  afterEach(() => {
    useAdminWorkStore().reset()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('refresh loads statistics and badges', async () => {
    answer = { data: { pendingProviders: 2, pendingChangeRequests: 3, totalCustomers: 9 } }
    const work = useAdminWorkStore()
    expect(work.badges).toEqual({ applications: 0, changeRequests: 0 })
    await work.refresh()
    expect(work.stats.totalCustomers).toBe(9)
    expect(work.badges).toEqual({ applications: 2, changeRequests: 3 })
    expect(work.error).toBe('')
    expect(work.loading).toBe(false)
  })

  it('refresh keeps old stats and sets error on failure', async () => {
    answer = { data: { pendingProviders: 1, pendingChangeRequests: 0 } }
    const work = useAdminWorkStore()
    await work.refresh()
    answer = { error: { response: { data: { message: 'Server error' } } } }
    await work.refresh()
    expect(work.stats.pendingProviders).toBe(1)
    expect(work.error).toBe('Server error')
    expect(work.loading).toBe(false)
  })

  it('polling refreshes on the interval and skips hidden tabs', async () => {
    vi.useFakeTimers()
    answer = { data: { pendingProviders: 4 } }
    const work = useAdminWorkStore()
    work.startPolling(1000)
    work.startPolling(1000) // a second start must not add another timer
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toBe(1)
    expect(work.badges.applications).toBe(4)

    vi.stubGlobal('document', { hidden: true })
    await vi.advanceTimersByTimeAsync(3000)
    expect(calls).toBe(1)
  })

  it('reset stops polling and clears stats', async () => {
    vi.useFakeTimers()
    answer = { data: { pendingProviders: 5 } }
    const work = useAdminWorkStore()
    await work.refresh()
    work.startPolling(1000)
    work.reset()
    expect(work.stats).toBe(null)
    expect(work.badges).toEqual({ applications: 0, changeRequests: 0 })
    calls = 0
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toBe(0)
  })
})
