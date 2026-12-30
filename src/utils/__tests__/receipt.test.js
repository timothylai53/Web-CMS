import { describe, it, expect } from 'vitest'
import { receiptBreakdown, receiptRows, receiptFileName, hasReceipt } from '../receipt.js'

const order = {
  orderNumber: 'ORD-20270301-004',
  createdAt: '2027-03-01T04:00:00.000Z',
  eventDate: '2027-04-10',
  eventTime: '12:00',
  location: 'Dewan Ipoh',
  numberOfPax: 120,
  packageName: 'Kenduri Klasik',
  customerName: 'Jane Customer',
  customerEmail: 'jane@example.com',
  paymentMethod: 'manual_transfer',
  paymentStatus: 'paid',
  subtotal: 3000,
  serviceFee: 150,
  deliveryFee: 50,
  totalAmount: 3200,
  providerId: { businessName: 'Dapur Mak Long' }
}

describe('receiptBreakdown', () => {
  it('uses the breakdown saved with the order', () => {
    expect(receiptBreakdown(order)).toEqual({ subtotal: 3000, serviceFee: 150, deliveryFee: 50, total: 3200 })
  })

  it('works the breakdown out from the total for orders saved before it was stored', () => {
    const old = { totalAmount: 680 }
    expect(receiptBreakdown(old)).toEqual({ subtotal: 600, serviceFee: 30, deliveryFee: 50, total: 680 })
  })
})

describe('receipt contents', () => {
  it('lists the order, the event and every charge', () => {
    expect(receiptRows(order)).toEqual({
      details: [
        ['Receipt no.', 'ORD-20270301-004'],
        ['Order date', '1 Mar 2027'],
        ['Caterer', 'Dapur Mak Long'],
        ['Billed to', 'Jane Customer (jane@example.com)'],
        ['Event', '10 Apr 2027, 12:00 · Dewan Ipoh'],
        ['Package', 'Kenduri Klasik · 120 guests'],
        ['Paid by', 'Bank transfer']
      ],
      charges: [
        ['Catering (as quoted)', 'RM 3,000.00'],
        ['Service fee (5%)', 'RM 150.00'],
        ['Delivery', 'RM 50.00']
      ],
      total: ['Total paid', 'RM 3,200.00']
    })
  })

  it('names online payments too', () => {
    expect(receiptRows({ ...order, paymentMethod: 'fpx' }).details[6]).toEqual(['Paid by', 'FPX online banking'])
  })

  it('is named after the order', () => {
    expect(receiptFileName(order)).toBe('CaterFlow-receipt-ORD-20270301-004.pdf')
  })

  it('exists only once the order is paid', () => {
    expect(hasReceipt(order)).toBe(true)
    expect(hasReceipt({ ...order, paymentStatus: 'pending_verification' })).toBe(false)
  })
})
