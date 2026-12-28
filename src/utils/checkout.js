// Builds the payment page's hand-off (sessionStorage 'checkoutData') straight from an
// accepted quotation. Same fees the old Checkout page showed; the server still works
// out the real price from the quotation when the order is created.
export const SERVICE_FEE_RATE = 0.05
export const DELIVERY_FEE = 50

const idOf = value => (value && typeof value === 'object' ? value._id || value.id || '' : value || '')

const toDateInput = value => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().split('T')[0]
}

export function buildCheckoutData(quotation, user) {
  const subtotal = Number(quotation.quotedAmount) || 0
  const serviceFee = subtotal * SERVICE_FEE_RATE
  const packageName = (quotation.packageId && typeof quotation.packageId === 'object' && quotation.packageId.name)
    || quotation.packageName
    || 'Custom quotation'

  return {
    quotationId: quotation._id || quotation.id,
    quotationNumber: quotation.quotationId || '',
    isQuotationOrder: true,
    providerId: idOf(quotation.providerId),
    providerName: (quotation.providerId && typeof quotation.providerId === 'object' && quotation.providerId.businessName) || '',
    packageId: idOf(quotation.packageId),
    packageName,
    numberOfGuests: Number(quotation.numberOfGuests) || 0,
    eventDate: toDateInput(quotation.eventDate),
    eventTime: quotation.eventTime || '12:00',
    eventLocation: quotation.location || '',
    fullName: quotation.customerName || user?.fullName || '',
    phone: quotation.phoneNumber || user?.phone || '',
    email: quotation.email || user?.email || '',
    notes: quotation.additionalRequests || '',
    selectedFoods: quotation.selectedFoods || [],
    selectedDrinks: quotation.selectedDrinks || [],
    selectedCakes: quotation.selectedCakes || [],
    subtotal,
    serviceFee,
    deliveryFee: DELIVERY_FEE,
    total: subtotal + serviceFee + DELIVERY_FEE
  }
}
