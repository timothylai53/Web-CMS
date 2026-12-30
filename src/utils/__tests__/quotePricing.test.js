import { describe, it, expect } from 'vitest'
import { buildQuotationRequest } from '../quoteRequest.js'
import { estimateQuote } from '../pricing.js'
import { customerWants, quotePricingBreakdown, normalizeAdditionalItems } from '../quotePricing.js'
import { categorizeRequirements, requirementBlocks } from '../quoteRequirements.js'

const FORM = { guests: '350', rice: [], mains: ['Rendang'], sides: [], drinks: [], desserts: [], remark: 'No beef please', eventDate: '2027-05-01', eventTime: '12:00', location: 'Shah Alam', wantsWaiters: false, wantsVenue: false }
// A quote request as the customer's package page sends it, with the package filled in as the API returns it
const requestFor = (pkg, form = {}) => {
  const body = buildQuotationRequest(pkg, { ...FORM, ...form }, { fullName: 'Aisyah' })
  return { ...body, packageId: pkg }
}

describe('the caterer\'s suggested price', () => {
  it('matches the customer\'s estimate for a lump-sum package with extra guests', () => {
    const pkg = { _id: 'p1', name: 'Majlis Nikah Set', isLumpSumPackage: true, price: 4500, minPax: 300, discountedPrice: 14 }
    const breakdown = quotePricingBreakdown(requestFor(pkg))
    expect(breakdown.discountedPackageSubtotal).toBe(estimateQuote(pkg, { guests: 350 }).total)
    expect(breakdown.discountedPackageSubtotal).toBe(5200)
    expect(breakdown.originalPackageSubtotal).toBe(4500)
    expect(breakdown.packageSubtotal).toBe(5200)
  })

  it('charges a per-guest package per guest even when "wedding" is in its name', () => {
    const pkg = { _id: 'p2', name: 'Wedding Buffet', price: 25, minPax: 100 }
    const breakdown = quotePricingBreakdown(requestFor(pkg, { guests: '200' }))
    expect(breakdown.originalPackageSubtotal).toBe(5000)
    expect(breakdown.packageSubtotal).toBe(5000)
  })

  it('uses the tiered discount the customer saw', () => {
    const pkg = { _id: 'p3', name: 'Kenduri', price: 20, discountEnabled: true, discountMinPax: 350, discountedPrice: 18 }
    const breakdown = quotePricingBreakdown(requestFor(pkg, { guests: '400' }))
    expect(breakdown.originalPackageSubtotal).toBe(8000)
    expect(breakdown.discountedPackageSubtotal).toBe(349 * 20 + 51 * 18)
    expect(breakdown.discountSavings).toBe(8000 - (349 * 20 + 51 * 18))
  })

  it('adds waiters and the venue only when the customer asked for them', () => {
    const pkg = { _id: 'p4', name: 'Kenduri', price: 10, waitersAvailable: true, waiterQuantity: 4, waiterFee: 80, venueAvailable: true, venueFee: 500 }
    const without = quotePricingBreakdown(requestFor(pkg, { guests: '100' }))
    expect(without.waiterServiceSubtotal).toBe(0)
    expect(without.venueServiceSubtotal).toBe(0)
    expect(without.packageSubtotal).toBe(1000)

    const withBoth = quotePricingBreakdown(requestFor(pkg, { guests: '100', wantsWaiters: true, wantsVenue: true, selectedVenue: 'Hall A' }))
    expect(withBoth.waiterServiceSubtotal).toBe(320)
    expect(withBoth.waiterQuantityUsed).toBe(4)
    expect(withBoth.venueServiceSubtotal).toBe(500)
    expect(withBoth.packageSubtotal).toBe(1820)
  })

  it('reads the customer\'s waiter and venue answers from the request', () => {
    const pkg = { _id: 'p5', name: 'Kenduri', price: 10, waitersAvailable: true, waiterQuantity: 2, waiterFee: 50, venueAvailable: true, venueFee: 300 }
    expect(customerWants(requestFor(pkg, { wantsWaiters: true }))).toEqual({ waiters: true, venue: false })
    expect(customerWants(requestFor(pkg, { wantsVenue: true }))).toEqual({ waiters: false, venue: true })
    // Older requests that don't say: the caterer's add-ons are offered as before
    expect(customerWants({ additionalRequests: '' })).toEqual({ waiters: true, venue: true })
  })

  it('falls back to the amount given when the package has no price', () => {
    const breakdown = quotePricingBreakdown({ numberOfGuests: 50, packageId: null }, 1234.567)
    expect(breakdown.hasPackagePricing).toBe(false)
    expect(breakdown.packageSubtotal).toBe(1234.57)
    expect(breakdown.originalPackageSubtotal).toBe(1234.57)
  })
})

describe('extra items on a quote', () => {
  it('keeps named rows, with at least one of each and whole sen', () => {
    expect(normalizeAdditionalItems([
      { name: ' Satay station ', category: 'Main Dish', quantity: '2', total: '300.456' },
      { name: '', total: 50 },
      { name: 'Canopy', quantity: 0, total: -5 }
    ])).toEqual([
      { name: 'Satay station', category: 'Main Dish', quantity: 2, total: 300.46 },
      { name: 'Canopy', category: '', quantity: 1, total: 0 }
    ])
    expect(normalizeAdditionalItems(null)).toEqual([])
  })
})

describe('the customer\'s requirements', () => {
  it('groups a quote request by dish type, add-ons and remarks, without the boilerplate', () => {
    const pkg = { _id: 'p6', name: 'Kenduri', price: 10, waitersAvailable: true, waiterQuantity: 2, waiterFee: 50 }
    const request = requestFor(pkg, { mains: ['Rendang', 'Ayam Masak Merah'], drinks: ['Teh Tarik'] })
    const groups = categorizeRequirements(request.additionalRequests)
    expect(groups).toEqual([
      { name: 'Main dish', items: ['Rendang', 'Ayam Masak Merah'] },
      { name: 'Beverage', items: ['Teh Tarik'] },
      { name: 'Waiter service', items: ['No'] },
      { name: 'Customer remarks', items: ['No beef please'] },
      { name: 'Note', items: ['Customer is requesting a custom quotation. Please review their requirements and provide a customized price quote.'] }
    ])
  })

  it('shows dishes as numbered lists and add-ons on one line', () => {
    const blocks = requirementBlocks([
      { name: 'Main dish', items: ['Rendang'] },
      { name: 'Waiter service', items: ['Yes (2 waiters', 'RM 100.00)'] },
      { name: 'Customer remarks', items: ['Halal only'] }
    ])
    expect(blocks).toEqual([
      { name: 'Main dish', mode: 'numbered', items: ['Rendang'] },
      { name: 'Waiter service', mode: 'line', text: 'Yes (2 waiters RM 100.00)', items: [] },
      { name: 'Customer remarks', mode: 'list', items: ['Halal only'] }
    ])
  })

  it('handles numbered items, headings on their own line and empty text', () => {
    expect(categorizeRequirements('Dietary: 1) No beef 2) Less spicy\nSetup:\n- Round tables')).toEqual([
      { name: 'Dietary', items: ['No beef', 'Less spicy'] },
      { name: 'Setup', items: ['Round tables'] }
    ])
    expect(categorizeRequirements('Need it set up by 12:30 in the level 12 pantry.')).toEqual([
      { name: 'General', items: ['Need it set up by 12:30 in the level 12 pantry.'] }
    ])
    expect(categorizeRequirements('Arrival: 11:45 at the side gate')).toEqual([{ name: 'Arrival', items: ['11:45 at the side gate'] }])
    expect(categorizeRequirements('')).toEqual([])
    expect(categorizeRequirements(null)).toEqual([])
  })
})
