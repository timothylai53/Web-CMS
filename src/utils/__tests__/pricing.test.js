import { describe, it, expect } from 'vitest'
import { estimateQuote, isLumpSumPackage, paxLimitError } from '../pricing.js'

describe('estimateQuote', () => {
  it('charges price per pax for a normal package', () => {
    const quote = estimateQuote({ price: 20, minPax: 50, maxPax: 500 }, { guests: 100 })
    expect(quote.total).toBe(2000)
    expect(quote.packageSubtotal).toBe(2000)
    expect(quote.discountApplied).toBe(false)
  })

  it('applies tiered pricing from the discount threshold upwards', () => {
    const pkg = { price: 20, discountEnabled: true, discountMinPax: 350, discountedPrice: 18 }
    const above = estimateQuote(pkg, { guests: 400 })
    expect(above.total).toBe(349 * 20 + 51 * 18)
    expect(above.discountApplied).toBe(true)
    const below = estimateQuote(pkg, { guests: 300 })
    expect(below.total).toBe(6000)
    expect(below.discountApplied).toBe(false)
  })

  it('charges the fixed price for a lump sum package, plus extra guests', () => {
    const pkg = { isLumpSumPackage: true, price: 3000, minPax: 100, discountedPrice: 25 }
    expect(estimateQuote(pkg, { guests: 80 }).total).toBe(3000)
    expect(estimateQuote(pkg, { guests: 120 }).total).toBe(3500)
  })

  it('adds waiter and venue add-ons only when chosen and available', () => {
    const pkg = { price: 10, waitersAvailable: true, waiterQuantity: 4, waiterFee: 80, venueAvailable: true, venueFee: 500 }
    const withAddons = estimateQuote(pkg, { guests: 10, wantsWaiters: true, wantsVenue: true })
    expect(withAddons.waiterTotal).toBe(320)
    expect(withAddons.venueTotal).toBe(500)
    expect(withAddons.total).toBe(100 + 320 + 500)
    const without = estimateQuote(pkg, { guests: 10 })
    expect(without.total).toBe(100)
    const unavailable = estimateQuote({ price: 10 }, { guests: 10, wantsWaiters: true, wantsVenue: true })
    expect(unavailable.total).toBe(100)
  })

  it('returns zeros without a package', () => {
    expect(estimateQuote(null, { guests: 10 }).total).toBe(0)
  })
})

describe('isLumpSumPackage', () => {
  it('uses the flag or the same name/description hints as the old menu page', () => {
    expect(isLumpSumPackage({ isLumpSumPackage: true })).toBe(true)
    expect(isLumpSumPackage({ isLumpSumPackage: 'true' })).toBe(true)
    expect(isLumpSumPackage({ name: 'Wedding Lump Sum Deal' })).toBe(true)
    expect(isLumpSumPackage({ description: 'Fixed total price for 100 pax' })).toBe(true)
    expect(isLumpSumPackage({ name: 'Classic Buffet' })).toBe(false)
    expect(isLumpSumPackage(null)).toBe(false)
  })
})

describe('paxLimitError', () => {
  it('enforces the package minimum and maximum', () => {
    expect(paxLimitError({ minPax: 50, maxPax: 200 }, 30)).toBe('This package requires at least 50 guests.')
    expect(paxLimitError({ minPax: 50, maxPax: 200 }, 250)).toBe('This package serves at most 200 guests.')
    expect(paxLimitError({ minPax: 50, maxPax: 200 }, 100)).toBeNull()
  })

  it('requires a whole number of guests', () => {
    expect(paxLimitError({ minPax: 1 }, 1.5)).toBe('Please enter number of guests.')
    expect(paxLimitError({ minPax: 1 }, 0)).toBe('Please enter number of guests.')
    expect(paxLimitError({ minPax: 1 }, '')).toBe('Please enter number of guests.')
  })

  it('lets lump sum packages go below their included guests', () => {
    expect(paxLimitError({ isLumpSumPackage: true, minPax: 100, maxPax: 300 }, 30)).toBeNull()
  })
})
