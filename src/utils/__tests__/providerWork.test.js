import { describe, it, expect } from 'vitest'
import {
  actionItems,
  revenueTotals,
  upcomingEvents,
  providerOrderStatus,
  providerQuotationStatus,
  nextOrderStep,
  completionBlocker,
  matchesOrderTab,
  matchesQuotationTab,
  quoteMessageForEditing,
  customerChatLink
} from '../providerWork.js'

// Wednesday 15 Sep 2027, midday local time
const now = new Date(2027, 8, 15, 12)
const day = (d, m = 9) => new Date(2027, m - 1, d, 10).toISOString()

describe('actionItems', () => {
  const orders = [
    { status: 'pending' },
    { status: 'pending', paymentStatus: 'pending_verification' },
    { status: 'cancelled', paymentStatus: 'pending_verification' },
    { status: 'confirmed', eventDate: '2027-09-18' },
    { status: 'confirmed', eventDate: '2027-09-30', cancellationRequest: { reason: 'Guests halved' } },
    { status: 'cancelled', paymentStatus: 'refund_pending' }
  ]
  const quotations = [{ status: 'pending' }, { status: 'reviewed' }, { status: 'quoted' }]

  it('counts the work waiting for the caterer', () => {
    const items = actionItems(orders, quotations, now)
    expect(items.map(i => [i.key, i.count])).toEqual([
      ['quotes', 2], ['confirm', 2], ['verify', 2], ['refunds', 1], ['cancelRequests', 1], ['events', 1]
    ])
  })

  it('words each item for its count and links to the right list', () => {
    const items = actionItems(orders, quotations, now)
    expect(items.map(i => i.label)).toEqual([
      '2 quotes to price', '2 orders to confirm', '2 bank transfers to verify', '1 refund to send',
      '1 cancellation request', '1 event in the next 7 days'
    ])
    expect(items.map(i => i.to)).toEqual([
      '/provider/quotations?tab=new', '/provider/orders?tab=new', '/provider/orders?tab=payment',
      '/provider/orders?tab=payment', '/provider/orders?tab=active', '/provider/events'
    ])
  })

  it('returns every item with a zero count when there is no work', () => {
    const items = actionItems([], [], now)
    expect(items).toHaveLength(6)
    expect(items.every(i => i.count === 0)).toBe(true)
    expect(actionItems(null, undefined, now).map(i => i.count)).toEqual([0, 0, 0, 0, 0, 0])
  })
})

describe('revenueTotals', () => {
  it('sums paid, non-cancelled orders for this week, this month and all time', () => {
    const orders = [
      { paymentStatus: 'paid', status: 'completed', totalAmount: 100, createdAt: day(14) },
      { paymentStatus: 'paid', status: 'confirmed', totalAmount: 200, createdAt: day(2) },
      { paymentStatus: 'paid', status: 'completed', totalAmount: 50, createdAt: day(30, 8) },
      { paymentStatus: 'pending_verification', status: 'pending', totalAmount: 999, createdAt: day(14) },
      { paymentStatus: 'paid', status: 'cancelled', totalAmount: 70, createdAt: day(14) }
    ]
    expect(revenueTotals(orders, now)).toEqual({ week: 100, month: 300, allTime: 350 })
  })

  it('is zero with no orders and ignores non-numeric amounts', () => {
    expect(revenueTotals([], now)).toEqual({ week: 0, month: 0, allTime: 0 })
    expect(revenueTotals([{ paymentStatus: 'paid', totalAmount: 'abc', createdAt: day(14) }], now))
      .toEqual({ week: 0, month: 0, allTime: 0 })
  })
})

describe('upcomingEvents', () => {
  const orders = [
    { _id: 'late', status: 'confirmed', eventDate: '2027-10-01' },
    { _id: 'soon', status: 'pending', eventDate: '2027-09-16' },
    { _id: 'today', status: 'preparing', eventDate: '2027-09-15' },
    { _id: 'past', status: 'confirmed', eventDate: '2027-09-10' },
    { _id: 'cancelled', status: 'cancelled', eventDate: '2027-09-20' },
    { _id: 'done', status: 'completed', eventDate: '2027-09-20' }
  ]

  it('lists open events from today onwards, soonest first', () => {
    expect(upcomingEvents(orders, now).map(o => o._id)).toEqual(['today', 'soon', 'late'])
  })

  it('respects the limit', () => {
    expect(upcomingEvents(orders, now, 2).map(o => o._id)).toEqual(['today', 'soon'])
  })
})

describe('provider status wording', () => {
  it('labels order states for the caterer', () => {
    expect(providerOrderStatus('pending')).toEqual({ label: 'New order', tone: 'amber' })
    expect(providerOrderStatus('confirmed')).toEqual({ label: 'Confirmed', tone: 'blue' })
    expect(providerOrderStatus('preparing')).toEqual({ label: 'Preparing', tone: 'blue' })
    expect(providerOrderStatus('completed')).toEqual({ label: 'Completed', tone: 'green' })
    expect(providerOrderStatus('cancelled')).toEqual({ label: 'Cancelled', tone: 'red' })
    expect(providerOrderStatus('weird')).toEqual({ label: 'New order', tone: 'amber' })
  })

  it('labels quotation states for the caterer', () => {
    expect(providerQuotationStatus('pending')).toEqual({ label: 'Needs a quote', tone: 'amber' })
    expect(providerQuotationStatus('reviewed')).toEqual({ label: 'Needs a quote', tone: 'amber' })
    expect(providerQuotationStatus('quoted')).toEqual({ label: 'Quote sent', tone: 'blue' })
    expect(providerQuotationStatus('quotedEdited')).toEqual({ label: 'Updated quote sent', tone: 'blue' })
    expect(providerQuotationStatus('accepted')).toEqual({ label: 'Accepted', tone: 'green' })
    expect(providerQuotationStatus('rejected')).toEqual({ label: 'Declined', tone: 'red' })
  })
})

describe('nextOrderStep', () => {
  it('moves an order one step along', () => {
    expect(nextOrderStep({ status: 'pending' })).toEqual({ status: 'confirmed', label: 'Confirm order' })
    expect(nextOrderStep({ status: 'confirmed' })).toEqual({ status: 'preparing', label: 'Start preparing' })
    expect(nextOrderStep({ status: 'preparing' })).toEqual({ status: 'completed', label: 'Mark completed' })
  })

  it('has no next step for finished orders', () => {
    expect(nextOrderStep({ status: 'completed' })).toBeNull()
    expect(nextOrderStep({ status: 'cancelled' })).toBeNull()
  })
})

describe('matchesOrderTab', () => {
  const pendingTransfer = { status: 'pending', paymentStatus: 'pending_verification' }
  const cancelledTransfer = { status: 'cancelled', paymentStatus: 'pending_verification' }

  it('groups orders into the provider tabs', () => {
    expect(matchesOrderTab({ status: 'pending' }, 'new')).toBe(true)
    expect(matchesOrderTab({ status: 'confirmed' }, 'active')).toBe(true)
    expect(matchesOrderTab({ status: 'preparing' }, 'active')).toBe(true)
    expect(matchesOrderTab({ status: 'completed' }, 'completed')).toBe(true)
    expect(matchesOrderTab({ status: 'cancelled' }, 'cancelled')).toBe(true)
    expect(matchesOrderTab({ status: 'pending' }, 'active')).toBe(false)
  })

  it('lists bank transfers to check under payment as well as their status tab', () => {
    expect(matchesOrderTab(pendingTransfer, 'payment')).toBe(true)
    expect(matchesOrderTab(pendingTransfer, 'new')).toBe(true)
    // Cancelled after saying they paid: the caterer still has to see whether the money came
    expect(matchesOrderTab(cancelledTransfer, 'payment')).toBe(true)
    expect(matchesOrderTab({ status: 'confirmed', paymentStatus: 'paid' }, 'payment')).toBe(false)
  })

  it('shows everything under all and nothing for an unknown tab', () => {
    expect(matchesOrderTab(cancelledTransfer, 'all')).toBe(true)
    expect(matchesOrderTab({ status: 'pending' }, 'nonsense')).toBe(false)
  })
})

describe('matchesQuotationTab', () => {
  it('groups quotations into the provider tabs', () => {
    expect(matchesQuotationTab({ status: 'pending' }, 'new')).toBe(true)
    expect(matchesQuotationTab({ status: 'reviewed' }, 'new')).toBe(true)
    expect(matchesQuotationTab({ status: 'quoted' }, 'sent')).toBe(true)
    expect(matchesQuotationTab({ status: 'quotedEdited' }, 'sent')).toBe(true)
    expect(matchesQuotationTab({ status: 'accepted' }, 'accepted')).toBe(true)
    expect(matchesQuotationTab({ status: 'rejected' }, 'declined')).toBe(true)
    expect(matchesQuotationTab({ status: 'quoted' }, 'new')).toBe(false)
  })

  it('shows everything under all and nothing for an unknown tab', () => {
    expect(matchesQuotationTab({ status: 'rejected' }, 'all')).toBe(true)
    expect(matchesQuotationTab({ status: 'pending' }, 'nonsense')).toBe(false)
  })
})

describe('quoteMessageForEditing', () => {
  it('drops the extra-items block and validity line the page appended when sending', () => {
    const sent = 'Dear Aisyah,\n\nHere is our offer.\n\n[Additional Items / Quantity Changes]\n1. Extra Waiter  Qty: 2\n\nQuote Valid Until: 4 Jan 2027'
    expect(quoteMessageForEditing(sent)).toBe('Dear Aisyah,\n\nHere is our offer.')
  })

  it('drops old internal notes and a validity line with no extra items', () => {
    expect(quoteMessageForEditing('Hello there.\n\nQuote Valid Until: Jan 4, 2027\n\n[Internal Notes]\ncall first')).toBe('Hello there.')
  })

  it('leaves a message without generated parts alone and copes with nothing', () => {
    expect(quoteMessageForEditing('Just a note.')).toBe('Just a note.')
    expect(quoteMessageForEditing(undefined)).toBe('')
  })
})

describe('customerChatLink', () => {
  it('opens the seller chat with the customer of a populated order', () => {
    const order = { userId: { _id: 'c1', username: 'aisyah' }, customerName: 'Aisyah Rahman' }
    expect(customerChatLink(order)).toEqual({
      path: '/provider/chat',
      query: { userId: 'c1', userName: 'Aisyah Rahman', userRole: 'customer' }
    })
  })

  it('accepts a plain customer id, as quotations may carry', () => {
    expect(customerChatLink({ userId: 'c2', customerName: 'Hafiz' }).query.userId).toBe('c2')
  })

  it('falls back to the username, then "Customer", for the name', () => {
    expect(customerChatLink({ userId: { _id: 'c3', username: 'priya' } }).query.userName).toBe('priya')
    expect(customerChatLink({ userId: 'c4' }).query.userName).toBe('Customer')
  })

  it('returns null when the customer account is gone', () => {
    expect(customerChatLink({ userId: null, customerName: 'Deleted' })).toBe(null)
    expect(customerChatLink(null)).toBe(null)
  })
})

describe('completionBlocker', () => {
  const ready = { status: 'preparing', paymentStatus: 'paid', eventDate: '2027-09-15' }

  it('lets a paid order be completed on or after its event day', () => {
    expect(completionBlocker(ready, now)).toBe('')
    expect(completionBlocker({ ...ready, eventDate: '2027-09-01' }, now)).toBe('')
  })

  it('waits for the payment first', () => {
    expect(completionBlocker({ ...ready, paymentStatus: 'pending_verification' }, now)).toBe('Mark the payment as received first')
  })

  it('waits for the event day', () => {
    expect(completionBlocker({ ...ready, eventDate: '2027-09-20' }, now)).toBe('You can complete it from 20 Sep 2027')
  })
})

describe('payments tab', () => {
  it('also holds refunds the caterer still has to send', () => {
    expect(matchesOrderTab({ status: 'cancelled', paymentStatus: 'refund_pending' }, 'payment')).toBe(true)
    expect(matchesOrderTab({ status: 'cancelled', paymentStatus: 'refunded' }, 'payment')).toBe(false)
  })
})

describe('expired quote requests', () => {
  it('leave the to-do list and are kept with the declined ones', () => {
    expect(providerQuotationStatus('expired')).toEqual({ label: 'Expired', tone: 'gray' })
    expect(matchesQuotationTab({ status: 'expired' }, 'new')).toBe(false)
    expect(matchesQuotationTab({ status: 'expired' }, 'declined')).toBe(true)
    expect(actionItems([], [{ status: 'expired' }])[0].count).toBe(0)
  })
})
