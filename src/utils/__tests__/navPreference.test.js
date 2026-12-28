import { describe, it, expect, vi, afterEach } from 'vitest'
import { readNavCollapsed, saveNavCollapsed, browserStorage, NAV_COLLAPSED_KEY } from '../navPreference.js'

const memoryStorage = () => {
  const data = {}
  return {
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value) },
    data
  }
}
const brokenStorage = {
  getItem: () => { throw new Error('blocked') },
  setItem: () => { throw new Error('blocked') }
}

describe('nav collapsed preference', () => {
  it('is expanded when nothing was saved', () => {
    expect(readNavCollapsed(memoryStorage())).toBe(false)
  })

  it('remembers collapsed and expanded', () => {
    const storage = memoryStorage()
    saveNavCollapsed(storage, true)
    expect(storage.data[NAV_COLLAPSED_KEY]).toBe('1')
    expect(readNavCollapsed(storage)).toBe(true)
    saveNavCollapsed(storage, false)
    expect(readNavCollapsed(storage)).toBe(false)
  })

  it('falls back to expanded when storage is blocked or missing', () => {
    expect(readNavCollapsed(brokenStorage)).toBe(false)
    expect(readNavCollapsed(undefined)).toBe(false)
    expect(() => saveNavCollapsed(brokenStorage, true)).not.toThrow()
    expect(() => saveNavCollapsed(undefined, true)).not.toThrow()
  })

  describe('browserStorage', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('returns undefined when reading localStorage throws', () => {
      const blocked = {}
      Object.defineProperty(blocked, 'localStorage', { get: () => { throw new Error('SecurityError') } })
      vi.stubGlobal('window', blocked)
      expect(browserStorage()).toBeUndefined()
    })

    it('returns window.localStorage when it is available', () => {
      const storage = memoryStorage()
      vi.stubGlobal('window', { localStorage: storage })
      expect(browserStorage()).toBe(storage)
    })
  })
})
