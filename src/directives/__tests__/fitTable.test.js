import { describe, it, expect } from 'vitest'
import { needsStacking, PHONE_QUERY } from '../fitTable.js'

describe('fit table', () => {
  it('always stacks on phones', () => {
    expect(needsStacking({ isPhone: true, tableWidth: 300, boxWidth: 340 })).toBe(true)
  })

  it('stacks when the table is wider than its box', () => {
    expect(needsStacking({ isPhone: false, tableWidth: 951, boxWidth: 694 })).toBe(true)
  })

  it('keeps the table when it fits, allowing a pixel of rounding', () => {
    expect(needsStacking({ isPhone: false, tableWidth: 694, boxWidth: 694 })).toBe(false)
    expect(needsStacking({ isPhone: false, tableWidth: 695, boxWidth: 694 })).toBe(false)
  })

  it('treats phones as 767px and narrower, like the rest of the portal', () => {
    expect(PHONE_QUERY).toBe('(max-width: 767px)')
  })
})
