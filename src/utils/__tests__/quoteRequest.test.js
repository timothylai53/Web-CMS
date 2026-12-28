import { describe, it, expect } from 'vitest'
import { buildQuotationRequest } from '../quoteRequest.js'

const user = { fullName: 'Jane Customer', email: 'jane@example.test', phone: '012-0000000' }
const baseForm = {
  guests: 100,
  eventDate: '2027-09-20',
  eventTime: '19:30',
  location: 'Dewan Seri Kenanga, Shah Alam',
  wantsWaiters: false,
  wantsVenue: false,
  selectedVenue: null,
  remark: '',
  rice: [],
  mains: [],
  sides: [],
  drinks: [],
  desserts: []
}

describe('buildQuotationRequest', () => {
  it('sends the same fields the old menu page sent', () => {
    const pkg = { _id: 'pkg1', name: 'Kenduri Klasik', price: 18, providerId: { _id: 'p1', businessName: 'Dapur Mak Long' } }
    const form = { ...baseForm, mains: ['Rendang'], drinks: ['Sirap'], desserts: ['Kuih'] }
    const data = buildQuotationRequest(pkg, form, user)
    expect(data).toMatchObject({
      providerId: 'p1',
      packageId: 'pkg1',
      customerName: 'Jane Customer',
      email: 'jane@example.test',
      phoneNumber: '012-0000000',
      numberOfGuests: 100,
      eventType: 'catering',
      selectedFoods: ['Rendang'],
      selectedDrinks: ['Sirap'],
      selectedCakes: ['Kuih'],
      eventDate: '2027-09-20',
      eventTime: '19:30',
      location: 'Dewan Seri Kenanga, Shah Alam'
    })
  })

  it('summarises the package, items and remarks for the caterer', () => {
    const pkg = { _id: 'pkg1', name: 'Kenduri Klasik', price: 18, providerId: 'p1', waitersAvailable: true, waiterQuantity: 6, waiterFee: 80 }
    const form = { ...baseForm, rice: ['Nasi Minyak'], mains: ['Rendang', 'Ayam'], sides: ['Acar'], wantsWaiters: true, remark: 'No peanuts' }
    const text = buildQuotationRequest(pkg, form, user).additionalRequests
    expect(text).toContain('BASED ON PACKAGE: Kenduri Klasik')
    expect(text).toContain('Standard Price: RM 18.00/pax × 100 guests = RM 1800.00')
    expect(text).toContain('Rice: Nasi Minyak\nMain Dishes: Rendang, Ayam\nSides: Acar')
    expect(text).toContain('Waiter Service: Yes (6 waiters × RM 80.00 = RM 480.00)')
    expect(text).toContain('CUSTOMER REMARKS:\nNo peanuts')
    expect(text.startsWith('━━━━ QUOTATION REQUEST ━━━━')).toBe(true)
  })

  it('describes discounts, lump sums and venue choices like before', () => {
    const tiered = { _id: 'a', name: 'Big', price: 20, providerId: 'p', discountEnabled: true, discountMinPax: 350, discountedPrice: 18 }
    const tieredText = buildQuotationRequest(tiered, { ...baseForm, guests: 400 }, user).additionalRequests
    expect(tieredText).toContain('Bulk Discount Config: 350+ pax at RM 18.00/pax')
    expect(tieredText).toContain('Applied Price Per Pax: RM 18.00 (DISCOUNT APPLIED)')

    const lump = { _id: 'b', name: 'Nikah Set', price: 4500, providerId: 'p', isLumpSumPackage: true, minPax: 300, venueAvailable: true, venueFee: 500 }
    const lumpText = buildQuotationRequest(lump, { ...baseForm, guests: 300, wantsVenue: true, selectedVenue: 'Dewan A' }, user).additionalRequests
    expect(lumpText).toContain('Standard Price: RM 4500.00 = RM 4500.00')
    expect(lumpText).toContain('Venue: Yes (Selected: Dewan A) (RM 500.00)')
    expect(lumpText).toContain('CUSTOMER REMARKS:\nNo special requests')
  })
})
