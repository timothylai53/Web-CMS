import { describe, it, expect } from 'vitest'
import { countUpValue, nextWord, prefersReducedMotion, staggerDelay } from '../motion.js'

describe('count up', () => {
  it('starts at zero and lands exactly on the number', () => {
    expect(countUpValue(1250, 0)).toBe(0)
    expect(countUpValue(1250, 1200)).toBe(1250)
    expect(countUpValue(1250, 5000)).toBe(1250)
  })

  it('eases out: most of the way there by halfway', () => {
    const halfway = countUpValue(1000, 600)
    expect(halfway).toBeGreaterThan(800)
    expect(halfway).toBeLessThan(1000)
  })

  it('only shows whole numbers', () => {
    expect(Number.isInteger(countUpValue(7, 300))).toBe(true)
  })

  it('treats a missing number as zero', () => {
    expect(countUpValue(undefined, 1200)).toBe(0)
  })
})

describe('stagger', () => {
  it('delays each card a little more than the last, up to a cap', () => {
    expect(staggerDelay(0)).toBe(0)
    expect(staggerDelay(2)).toBe(160)
    expect(staggerDelay(20)).toBe(400)
  })
})

describe('rotating words', () => {
  it('moves to the next word and wraps around', () => {
    expect(nextWord(0, ['a', 'b', 'c'])).toBe(1)
    expect(nextWord(2, ['a', 'b', 'c'])).toBe(0)
  })
})

describe('reduced motion', () => {
  it('follows the visitor setting', () => {
    const win = reduce => ({ matchMedia: query => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' }) })
    expect(prefersReducedMotion(win(true))).toBe(true)
    expect(prefersReducedMotion(win(false))).toBe(false)
  })

  it('treats a browser without matchMedia as no preference', () => {
    expect(prefersReducedMotion({})).toBe(false)
    expect(prefersReducedMotion(undefined)).toBe(false)
  })
})
