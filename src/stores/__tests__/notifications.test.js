import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

let inbox = { notifications: [], unreadCount: 0 }
let listCalls = 0
const marked = []
vi.mock('@/services/api', () => ({
  notificationAPI: {
    list: () => { listCalls++; return Promise.resolve({ data: inbox }) },
    markRead: (id) => { marked.push(id); return Promise.resolve({ data: { unreadCount: 0 } }) },
    markAllRead: () => { marked.push('all'); return Promise.resolve({ data: { unreadCount: 0 } }) }
  }
}))

const { useNotificationsStore } = await import('../notifications.js')

const note = (id, read = false) => ({ _id: id, title: `Note ${id}`, read, link: '/orders' })

describe('notifications store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    inbox = { notifications: [note('a'), note('b', true)], unreadCount: 1 }
    listCalls = 0
    marked.length = 0
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('loads the newest notifications and the unread count', async () => {
    const store = useNotificationsStore()
    await store.refresh()
    expect(store.items.map(n => n._id)).toEqual(['a', 'b'])
    expect(store.unreadCount).toBe(1)
  })

  it('marking one read updates it straight away', async () => {
    const store = useNotificationsStore()
    await store.refresh()
    await store.markRead(store.items[0])
    expect(store.items[0].read).toBe(true)
    expect(store.unreadCount).toBe(0)
    expect(marked).toEqual(['a'])
  })

  it('does not ask the server again for one that is already read', async () => {
    const store = useNotificationsStore()
    await store.refresh()
    await store.markRead(store.items[1])
    expect(marked).toEqual([])
  })

  it('can mark everything read', async () => {
    inbox = { notifications: [note('a'), note('b')], unreadCount: 2 }
    const store = useNotificationsStore()
    await store.refresh()
    await store.markAllRead()
    expect(store.items.every(n => n.read)).toBe(true)
    expect(store.unreadCount).toBe(0)
    expect(marked).toEqual(['all'])
  })

  it('checks for new notifications every minute until stopped, then forgets them', async () => {
    const store = useNotificationsStore()
    store.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(listCalls).toBe(1)
    await vi.advanceTimersByTimeAsync(60 * 1000)
    expect(listCalls).toBe(2)

    store.stop()
    expect(store.items).toEqual([])
    expect(store.unreadCount).toBe(0)
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(listCalls).toBe(2)
  })

  it('starting twice does not check twice as often', async () => {
    const store = useNotificationsStore()
    store.start()
    store.start()
    await vi.advanceTimersByTimeAsync(60 * 1000)
    expect(listCalls).toBe(2)
  })
})
