import { describe, it, expect } from 'vitest'
import { orderStatus, paymentStatus, orderTab, quotationStatus, quotationTab } from '../statusLabels.js'

describe('order status labels', () => {
  it('gives every order status a friendly label and tone', () => {
    expect(orderStatus('pending')).toEqual({ label: 'Awaiting confirmation', tone: 'amber' })
    expect(orderStatus('confirmed')).toEqual({ label: 'Confirmed', tone: 'blue' })
    expect(orderStatus('preparing')).toEqual({ label: 'Being prepared', tone: 'blue' })
    expect(orderStatus('completed')).toEqual({ label: 'Completed', tone: 'green' })
    expect(orderStatus('cancelled')).toEqual({ label: 'Cancelled', tone: 'red' })
    expect(orderStatus(undefined)).toEqual({ label: 'Awaiting confirmation', tone: 'amber' })
  })

  it('labels payment states', () => {
    expect(paymentStatus('pending')).toEqual({ label: 'Payment pending', tone: 'amber' })
    expect(paymentStatus('pending_verification')).toEqual({ label: 'Verifying payment', tone: 'amber' })
    expect(paymentStatus('paid')).toEqual({ label: 'Paid', tone: 'green' })
    expect(paymentStatus('refunded')).toEqual({ label: 'Refunded', tone: 'gray' })
    expect(paymentStatus('refund_pending')).toEqual({ label: 'Refund on its way', tone: 'amber' })
  })

  it('sorts orders into Active, Completed and Cancelled tabs', () => {
    expect(['pending', 'confirmed', 'preparing'].map(orderTab)).toEqual(['active', 'active', 'active'])
    expect(orderTab('completed')).toBe('completed')
    expect(orderTab('cancelled')).toBe('cancelled')
  })
})

describe('quotation status labels', () => {
  it('labels quotation states', () => {
    expect(quotationStatus('pending')).toEqual({ label: 'Awaiting quote', tone: 'amber' })
    expect(quotationStatus('reviewed')).toEqual({ label: 'Awaiting quote', tone: 'amber' })
    expect(quotationStatus('quoted')).toEqual({ label: 'Quote received', tone: 'blue' })
    expect(quotationStatus('quotedEdited')).toEqual({ label: 'Updated quote', tone: 'blue' })
    expect(quotationStatus('accepted')).toEqual({ label: 'Accepted', tone: 'green' })
    expect(quotationStatus('rejected')).toEqual({ label: 'Rejected', tone: 'red' })
    expect(quotationStatus('expired')).toEqual({ label: 'Expired', tone: 'gray' })
  })

  it('sorts quotations into tabs', () => {
    expect(['pending', 'reviewed'].map(quotationTab)).toEqual(['awaiting', 'awaiting'])
    expect(['quoted', 'quotedEdited'].map(quotationTab)).toEqual(['quoted', 'quoted'])
    expect(quotationTab('accepted')).toBe('accepted')
    // A request the caterer never priced in time is closed, with the declined ones
    expect(quotationTab('expired')).toBe('rejected')
    expect(quotationTab('rejected')).toBe('rejected')
  })
})
