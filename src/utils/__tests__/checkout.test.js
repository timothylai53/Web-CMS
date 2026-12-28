import { describe, it, expect } from 'vitest'
import { buildCheckoutData } from '../checkout.js'

const quotation = {
  _id: 'q1',
  quotationId: 'QT-0007',
  providerId: { _id: 'p1', businessName: 'Dapur Mak Long' },
  packageId: { _id: 'pkg1', name: 'Nasi Minyak Wedding Set' },
  quotedAmount: 2000,
  numberOfGuests: 100,
  eventDate: '2027-09-20T00:00:00.000Z',
  eventTime: '19:30',
  location: 'Dewan Seri Kenanga, Shah Alam',
  customerName: 'Aisyah Rahman',
  phoneNumber: '012-3456789',
  email: 'aisyah@example.test',
  additionalRequests: 'No peanuts',
  selectedFoods: ['Rendang'],
  selectedDrinks: ['Sirap'],
  selectedCakes: []
}

describe('buildCheckoutData', () => {
  it('prices an accepted quotation with the 5% service fee and RM 50 delivery', () => {
    const data = buildCheckoutData(quotation, null)
    expect(data.subtotal).toBe(2000)
    expect(data.serviceFee).toBe(100)
    expect(data.deliveryFee).toBe(50)
    expect(data.total).toBe(2150)
  })

  it('carries the quotation, event and contact details the payment page needs', () => {
    const data = buildCheckoutData(quotation, null)
    expect(data).toMatchObject({
      quotationId: 'q1',
      quotationNumber: 'QT-0007',
      isQuotationOrder: true,
      providerId: 'p1',
      packageId: 'pkg1',
      packageName: 'Nasi Minyak Wedding Set',
      numberOfGuests: 100,
      eventDate: '2027-09-20',
      eventTime: '19:30',
      eventLocation: 'Dewan Seri Kenanga, Shah Alam',
      fullName: 'Aisyah Rahman',
      phone: '012-3456789',
      email: 'aisyah@example.test',
      notes: 'No peanuts',
      selectedFoods: ['Rendang'],
      selectedDrinks: ['Sirap'],
      selectedCakes: []
    })
  })

  it('falls back to the signed-in user and sensible defaults', () => {
    const data = buildCheckoutData(
      { _id: 'q2', providerId: 'p2', packageId: 'pkg2', quotedAmount: '1000', numberOfGuests: 50, eventDate: 'bad' },
      { fullName: 'Daniel Tan', phone: '011-1111111', email: 'daniel@example.test' }
    )
    expect(data.providerId).toBe('p2')
    expect(data.packageId).toBe('pkg2')
    expect(data.packageName).toBe('Custom quotation')
    expect(data.fullName).toBe('Daniel Tan')
    expect(data.phone).toBe('011-1111111')
    expect(data.email).toBe('daniel@example.test')
    expect(data.eventDate).toBe('')
    expect(data.eventTime).toBe('12:00')
    expect(data.total).toBe(1100)
    expect(data.selectedFoods).toEqual([])
  })

  it('names the caterer for the order summary', () => {
    expect(buildCheckoutData(quotation, null).providerName).toBe('Dapur Mak Long')
    expect(buildCheckoutData({ ...quotation, providerId: 'p1' }, null).providerName).toBe('')
  })
})
