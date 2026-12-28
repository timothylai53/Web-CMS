import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('@/services/api', () => ({ authAPI: {} }))

// The store keeps the session in sessionStorage; node has none, so use a simple stand-in
const memoryStorage = () => {
  const items = new Map()
  return {
    getItem: key => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: key => items.delete(key)
  }
}

const { useAuthStore } = await import('../auth.js')

describe('auth store updateUser', () => {
  beforeEach(() => {
    globalThis.sessionStorage = memoryStorage()
    globalThis.localStorage = memoryStorage()
    setActivePinia(createPinia())
  })

  it('merges the saved details into the signed-in user and keeps them after a reload', () => {
    const auth = useAuthStore()
    auth.user = { id: 'u1', role: 'customer', email: 'j@x.com', fullName: 'Jane' }
    auth.updateUser({ fullName: 'Jane Customer', phone: '012' })
    expect(auth.user).toEqual({ id: 'u1', role: 'customer', email: 'j@x.com', fullName: 'Jane Customer', phone: '012' })
    expect(JSON.parse(sessionStorage.getItem('user')).fullName).toBe('Jane Customer')
  })

  it('never lets saved details change who the user is', () => {
    const auth = useAuthStore()
    auth.user = { id: 'u1', role: 'customer', email: 'j@x.com' }
    auth.updateUser({ _id: 'u1', role: 'superadmin', email: 'other@x.com', fullName: 'Jane' })
    expect(auth.user.role).toBe('customer')
    expect(auth.user.email).toBe('j@x.com')
    expect(auth.user.fullName).toBe('Jane')
  })

  it('does nothing when no one is signed in', () => {
    const auth = useAuthStore()
    auth.updateUser({ fullName: 'Ghost' })
    expect(auth.user).toBe(null)
    expect(sessionStorage.getItem('user')).toBe(null)
  })
})
