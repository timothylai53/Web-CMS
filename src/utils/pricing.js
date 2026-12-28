// Same rules as the old Menu page, so customer estimates match what providers expect.
export function isLumpSumPackage(pkg) {
  if (!pkg) return false
  if (pkg.isLumpSumPackage === true || String(pkg.isLumpSumPackage).toLowerCase() === 'true') return true
  const packageName = String(pkg.name || '').toLowerCase()
  const packageDescription = String(pkg.description || '').toLowerCase()
  return packageName.includes('lump sum')
    || packageName.includes('lumsum')
    || packageDescription.includes('lump sum')
    || packageDescription.includes('lumsum')
    || packageDescription.includes('fixed total price')
    || packageName.includes('premium')
    || packageDescription.includes('one-set special package')
}

function packagePrice(pkg, guests) {
  const basePrice = Number(pkg.price) || 0

  if (isLumpSumPackage(pkg)) {
    const included = Number(pkg.minPax || 1)
    if (guests <= included) return { subtotal: basePrice, discountApplied: false }
    const extraRate = Number(pkg.discountedPrice) || 0
    return { subtotal: basePrice + (guests - included) * extraRate, discountApplied: false }
  }

  const threshold = Number(pkg.discountMinPax)
  if (pkg.discountEnabled && threshold > 0 && guests >= threshold) {
    const discountPrice = Number(pkg.discountedPrice) || 0
    const normalPax = Math.max(0, threshold - 1)
    const discountedPax = Math.max(0, guests - normalPax)
    return { subtotal: normalPax * basePrice + discountedPax * discountPrice, discountApplied: true }
  }

  return { subtotal: guests * basePrice, discountApplied: false }
}

export function estimateQuote(pkg, { guests, wantsWaiters = false, wantsVenue = false } = {}) {
  if (!pkg) return { packageSubtotal: 0, waiterTotal: 0, venueTotal: 0, total: 0, discountApplied: false }
  const pax = Number(guests) || 0
  const { subtotal, discountApplied } = packagePrice(pkg, pax)
  const waiterTotal = pkg.waitersAvailable && wantsWaiters
    ? (Number(pkg.waiterQuantity) || 0) * (Number(pkg.waiterFee) || 0)
    : 0
  const venueTotal = pkg.venueAvailable && wantsVenue ? Number(pkg.venueFee) || 0 : 0
  return {
    packageSubtotal: subtotal,
    waiterTotal,
    venueTotal,
    total: subtotal + waiterTotal + venueTotal,
    discountApplied
  }
}

export function paxLimitError(pkg, guests) {
  const pax = guests === '' || guests === null || guests === undefined ? NaN : Number(guests)
  if (!Number.isInteger(pax) || pax < 1) return 'Please enter number of guests.'
  if (!pkg) return null
  const minPax = Number(pkg.minPax) || 0
  const maxPax = Number(pkg.maxPax) || 0
  if (!isLumpSumPackage(pkg) && minPax > 0 && pax < minPax) {
    return `This package requires at least ${minPax} guests.`
  }
  if (maxPax > 0 && pax > maxPax) return `This package serves at most ${maxPax} guests.`
  return null
}
