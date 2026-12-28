import { describe, it, expect } from 'vitest'
import { safeRedirect } from '../redirect.js'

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
