// The price the caterer is shown when pricing a request. It follows the same rules as the
// estimate the customer saw on the package page (src/utils/pricing.js), so the two agree.
import { estimateQuote, isLumpSumPackage } from './pricing.js'
import { categorizeRequirements } from './quoteRequirements.js'

export const roundMoney = value => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round((number + Number.EPSILON) * 100) / 100 : 0
}

export const requestText = quotation => quotation?.additionalRequests || quotation?.specialRequirements || ''

// Whether the customer asked for waiters and the venue. Requests that don't say (older ones)
// keep the caterer's add-ons in, as the pricing page always did.
export function customerWants(quotation) {
  const groups = categorizeRequirements(requestText(quotation))
  const answer = name => {
    const group = groups.find(entry => entry.name === name)
    return group ? !/^no\b/i.test(group.items[0] || '') : true
  }
  return { waiters: answer('Waiter service'), venue: answer('Venue') }
}

export function quotePricingBreakdown(quotation, fallbackSubtotal = 0) {
  const pkg = quotation?.packageId && typeof quotation.packageId === 'object' ? quotation.packageId : null
  const guestsCount = Math.max(0, Number(quotation?.numberOfGuests) || 0)
  const wants = customerWants(quotation)
  const estimate = estimateQuote(pkg, { guests: guestsCount, wantsWaiters: wants.waiters, wantsVenue: wants.venue })
  const listPrice = Math.max(0, Number(pkg?.price) || 0)
  const original = isLumpSumPackage(pkg) ? listPrice : listPrice * guestsCount

  const hasPackagePricing = original > 0 || estimate.waiterTotal > 0 || estimate.venueTotal > 0
  const fallback = roundMoney(Math.max(0, Number(fallbackSubtotal) || 0))
  const orFallback = value => (hasPackagePricing ? roundMoney(value) : fallback)

  return {
    hasPackagePricing,
    guestsCount,
    waiterQuantityUsed: Math.max(1, Number(pkg?.waiterQuantity) || 0),
    originalPackageSubtotal: orFallback(original),
    discountedPackageSubtotal: orFallback(estimate.packageSubtotal),
    waiterServiceSubtotal: roundMoney(estimate.waiterTotal),
    venueServiceSubtotal: roundMoney(estimate.venueTotal),
    originalWithServicesSubtotal: orFallback(original + estimate.waiterTotal + estimate.venueTotal),
    packageSubtotal: orFallback(estimate.total),
    discountSavings: hasPackagePricing ? roundMoney(Math.max(0, original - estimate.packageSubtotal)) : 0
  }
}

// The extra items the caterer added: named rows only, at least one of each, in whole sen
export function normalizeAdditionalItems(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map(row => ({
      name: String(row?.name || '').trim(),
      category: String(row?.category || '').trim(),
      quantity: Math.max(1, Number(row?.quantity) || 1),
      total: roundMoney(Math.max(0, Number(row?.total) || 0))
    }))
    .filter(row => row.name)
}
