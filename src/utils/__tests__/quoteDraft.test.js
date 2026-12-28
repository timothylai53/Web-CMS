import { describe, it, expect } from 'vitest'
import { saveQuoteDraft, loadQuoteDraft, clearQuoteDraft } from '../quoteDraft.js'

const memoryStorage = () => {
  const map = new Map()
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    map
  }
}
const throwingStorage = {
  getItem: () => { throw new Error('blocked') },
  setItem: () => { throw new Error('blocked') },
  removeItem: () => { throw new Error('blocked') }
}

describe('quote drafts', () => {
  it('round-trips a draft per package', () => {
    const storage = memoryStorage()
    saveQuoteDraft('pkg1', { guests: 120, location: 'Shah Alam' }, storage)
    expect(storage.map.has('caterflow.quoteDraft.pkg1')).toBe(true)
    expect(loadQuoteDraft('pkg1', storage)).toEqual({ guests: 120, location: 'Shah Alam' })
    expect(loadQuoteDraft('pkg2', storage)).toBeNull()
    clearQuoteDraft('pkg1', storage)
    expect(loadQuoteDraft('pkg1', storage)).toBeNull()
  })

  it('returns null for corrupt drafts', () => {
    const storage = memoryStorage()
    storage.setItem('caterflow.quoteDraft.pkg1', '{bad json')
    expect(loadQuoteDraft('pkg1', storage)).toBeNull()
    storage.setItem('caterflow.quoteDraft.pkg1', '"just a string"')
    expect(loadQuoteDraft('pkg1', storage)).toBeNull()
  })

  it('never throws when storage is blocked', () => {
    expect(loadQuoteDraft('pkg1', throwingStorage)).toBeNull()
    expect(() => saveQuoteDraft('pkg1', { guests: 1 }, throwingStorage)).not.toThrow()
    expect(() => clearQuoteDraft('pkg1', throwingStorage)).not.toThrow()
  })
})
