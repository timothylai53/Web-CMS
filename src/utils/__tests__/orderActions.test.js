import { describe, it, expect, vi } from 'vitest'
import { customerCancelOption, payDeadline, payByCard, canSendSlip, slipFileProblem } from '../orderActions.js'

describe('what a customer can do to cancel', () => {
  it('cancels a pending order straight away', () => {
    expect(customerCancelOption({ status: 'pending' })).toBe('cancel')
  })

  it('asks the caterer once the order is confirmed', () => {
    expect(customerCancelOption({ status: 'confirmed' })).toBe('request')
    expect(customerCancelOption({ status: 'preparing' })).toBe('request')
    expect(customerCancelOption({ status: 'confirmed', cancellationRequest: { reason: 'x' } })).toBe('requested')
  })

  it('has nothing to offer for a finished order', () => {
    expect(customerCancelOption({ status: 'completed' })).toBe(null)
    expect(customerCancelOption({ status: 'cancelled' })).toBe(null)
  })
})

describe('time to pay an accepted quote', () => {
  const quote = { status: 'accepted', acceptedAt: '2027-03-01T04:00:00Z', eventDate: '2027-03-20' }

  it('gives 48 hours from accepting', () => {
    expect(payDeadline(quote, new Date('2027-03-01T05:00:00Z'))).toEqual({ overdue: false, text: 'Pay by 3 Mar 2027, 12:00' })
  })

  it('says when the time has run out', () => {
    expect(payDeadline(quote, new Date('2027-03-04T00:00:00Z'))).toEqual({ overdue: true, text: 'The time to pay ran out on 3 Mar 2027' })
  })

  it('never runs past the start of the event day', () => {
    const soon = { ...quote, eventDate: '2027-03-02' }
    expect(payDeadline(soon, new Date('2027-03-01T05:00:00Z')).text).toBe('Pay by 2 Mar 2027, 00:00')
  })

  it('has no deadline for quotes accepted before the rule, or not accepted', () => {
    expect(payDeadline({ ...quote, acceptedAt: null })).toBe(null)
    expect(payDeadline({ ...quote, status: 'quoted' })).toBe(null)
  })
})

describe('paying by card', () => {
  it('saves the order before charging the card, then checks the payment', async () => {
    const calls = []
    const order = await payByCard({
      createOrder: vi.fn(async () => { calls.push('order'); return { _id: 'o1' } }),
      confirmCard: vi.fn(async () => { calls.push('card'); return {} }),
      verify: vi.fn(async id => { calls.push(`verify ${id}`) })
    })
    expect(calls).toEqual(['order', 'card', 'verify o1'])
    expect(order._id).toBe('o1')
  })

  it("stops with the card's message when the bank declines it", async () => {
    const verify = vi.fn()
    await expect(payByCard({
      createOrder: async () => ({ _id: 'o1' }),
      confirmCard: async () => ({ error: { message: 'Your card was declined.' } }),
      verify
    })).rejects.toThrow('Your card was declined.')
    expect(verify).not.toHaveBeenCalled()
  })

  it('still counts as paid when the card went through but the check with our server failed', async () => {
    const order = await payByCard({
      createOrder: async () => ({ _id: 'o1' }),
      confirmCard: async () => ({ paymentIntent: { status: 'succeeded' } }),
      verify: async () => { throw new Error('Network Error') }
    })
    expect(order._id).toBe('o1')
  })
})

describe('transfer slips', () => {
  const transfer = { paymentMethod: 'manual_transfer', status: 'pending', paymentStatus: 'pending_verification' }

  it('can be sent for a bank transfer the caterer has not confirmed', () => {
    expect(canSendSlip(transfer)).toBe(true)
    expect(canSendSlip({ ...transfer, paymentStatus: 'pending' })).toBe(true)
  })

  it('are not asked for once paid, cancelled or paid online', () => {
    expect(canSendSlip({ ...transfer, paymentStatus: 'paid' })).toBe(false)
    expect(canSendSlip({ ...transfer, status: 'cancelled' })).toBe(false)
    expect(canSendSlip({ ...transfer, paymentMethod: 'card' })).toBe(false)
  })

  it('accepts photos and PDFs up to 5 MB', () => {
    expect(slipFileProblem({ type: 'image/jpeg', size: 1000 })).toBe('')
    expect(slipFileProblem({ type: 'application/pdf', size: 5 * 1024 * 1024 })).toBe('')
    expect(slipFileProblem({ type: 'image/heic', size: 1000 })).toMatch(/photo .* or a PDF/)
    expect(slipFileProblem({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/)
  })
})
