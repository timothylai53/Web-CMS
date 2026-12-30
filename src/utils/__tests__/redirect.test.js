import { describe, it, expect } from 'vitest'
import { safeRedirect, signInReason } from '../redirect.js'

describe('safeRedirect', () => {
  it('keeps same-site paths', () => {
    expect(safeRedirect('/packages/abc?x=1')).toBe('/packages/abc?x=1')
    expect(safeRedirect('/quotations')).toBe('/quotations')
  })

  it('rejects anything that could leave the site', () => {
    for (const value of ['//evil.com', 'https://evil.com', '/\\evil.com', 'packages', '', undefined, null, '/x?next=https://evil.com', 'javascript:alert(1)']) {
      expect(safeRedirect(value)).toBe('/')
    }
  })

  it('uses the given fallback', () => {
    expect(safeRedirect('//evil.com', '/caterers')).toBe('/caterers')
  })
})

describe('why we ask you to sign in', () => {
  it('explains that menus and prices need an account', () => {
    expect(signInReason('/caterers/6b348fd46564107dfc6a913b')).toMatch(/menus and prices/)
    expect(signInReason('/packages/abc')).toMatch(/menus and prices/)
  })

  it('says nothing special for other pages', () => {
    expect(signInReason('/orders')).toBe('')
    expect(signInReason('/caterers')).toBe('')
    expect(signInReason('')).toBe('')
    expect(signInReason(undefined)).toBe('')
  })
})
