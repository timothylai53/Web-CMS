import { estimateQuote, isLumpSumPackage } from './pricing.js'

// Builds the quotation request exactly as the old Menu page did (same fields and the
// same summary text), so caterers see requests in the format they already know.
export function buildQuotationRequest(pkg, form, user) {
  const guests = parseInt(form.guests)
  const { waiterTotal, venueTotal } = estimateQuote(pkg, {
    guests,
    wantsWaiters: form.wantsWaiters,
    wantsVenue: form.wantsVenue
  })

  const itemsSummary = []
  if (form.rice.length > 0) itemsSummary.push(`Rice: ${form.rice.join(', ')}`)
  if (form.mains.length > 0) itemsSummary.push(`Main Dishes: ${form.mains.join(', ')}`)
  if (form.sides.length > 0) itemsSummary.push(`Sides: ${form.sides.join(', ')}`)
  if (form.drinks.length > 0) itemsSummary.push(`Drinks: ${form.drinks.join(', ')}`)
  if (form.desserts.length > 0) itemsSummary.push(`Desserts: ${form.desserts.join(', ')}`)
  if (pkg.waitersAvailable) {
    itemsSummary.push(
      `Waiter Service: ${form.wantsWaiters ? `Yes (${pkg.waiterQuantity || 0} waiters × RM ${(Number(pkg.waiterFee) || 0).toFixed(2)} = RM ${waiterTotal.toFixed(2)})` : 'No'}`
    )
  }
  if (pkg.venueAvailable) {
    const venueSelectionText = form.wantsVenue && form.selectedVenue
      ? `Yes (Selected: ${form.selectedVenue})`
      : (form.wantsVenue ? 'Yes' : 'No')
    itemsSummary.push(`Venue: ${venueSelectionText} (RM ${venueTotal.toFixed(2)})`)
  }

  const hasPackageDiscount = Boolean(pkg.discountEnabled)
    && Number(pkg.discountMinPax) > 0
    && Number.isFinite(Number(pkg.discountedPrice))
  const isDiscountApplied = hasPackageDiscount && guests >= Number(pkg.discountMinPax)
  const standardPerPax = Number(pkg.price) || 0
  const isLumpSum = isLumpSumPackage(pkg)
  const appliedPrice = isDiscountApplied
    ? (Number(pkg.discountedPrice) || standardPerPax)
    : standardPerPax
  const standardPrice = isLumpSum ? appliedPrice : appliedPrice * guests
  const discountDetails = hasPackageDiscount
    ? (isLumpSum
      ? `
Bulk Discount Config: ${Number(pkg.discountMinPax)}+ pax at RM ${Number(pkg.discountedPrice).toFixed(2)} total
Applied Total Price: RM ${appliedPrice.toFixed(2)} (${isDiscountApplied ? 'DISCOUNT APPLIED' : 'NORMAL RATE'})`
      : `
Bulk Discount Config: ${Number(pkg.discountMinPax)}+ pax at RM ${Number(pkg.discountedPrice).toFixed(2)}/pax
Applied Price Per Pax: RM ${appliedPrice.toFixed(2)} (${isDiscountApplied ? 'DISCOUNT APPLIED' : 'NORMAL RATE'})`)
    : ''

  return {
    providerId: pkg.providerId?._id || pkg.providerId,
    packageId: pkg._id || pkg.id,
    customerName: user?.fullName || user?.username || 'Customer',
    email: user?.email || '',
    phoneNumber: user?.phone || '',
    numberOfGuests: guests,
    eventType: 'catering',
    selectedFoods: form.mains,
    selectedDrinks: form.drinks,
    selectedCakes: form.desserts,
    additionalRequests: `━━━━ QUOTATION REQUEST ━━━━

BASED ON PACKAGE: ${pkg.name}
Standard Price: RM ${standardPerPax.toFixed(2)}${isLumpSum ? '' : `/pax × ${guests} guests`} = RM ${standardPrice.toFixed(2)}${discountDetails}

SELECTED ITEMS:
${itemsSummary.join('\n')}

CUSTOMER REMARKS:
${form.remark || 'No special requests'}

━━━━━━━━━━━━━━━━━━━━━━━━━━
Note: Customer is requesting a custom quotation. Please review their requirements and provide a customized price quote.`,
    eventDate: form.eventDate,
    eventTime: form.eventTime,
    location: form.location
  }
}
