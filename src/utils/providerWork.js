import { formatDate } from './format.js'

// What a caterer needs to act on, worked out from the orders and quotations the portal already loads.

const DAY = 24 * 60 * 60 * 1000
const list = value => (Array.isArray(value) ? value : [])

// Start of the local calendar day. "2027-09-18" is read as a local date, not UTC midnight.
function startOfDay(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`
const isOpen = order => order.status !== 'cancelled' && order.status !== 'completed'

export function actionItems(orders, quotations, now = new Date()) {
  const allOrders = list(orders)
  const today = startOfDay(now)
  const weekAhead = new Date(today.getTime() + 7 * DAY)

  const quotes = list(quotations).filter(q => q.status === 'pending' || q.status === 'reviewed').length
  const confirm = allOrders.filter(o => o.status === 'pending').length
  const verify = allOrders.filter(o => o.paymentStatus === 'pending_verification').length
  const refunds = allOrders.filter(o => o.paymentStatus === 'refund_pending').length
  const cancelRequests = allOrders.filter(o => o.cancellationRequest && isOpen(o)).length
  const events = allOrders.filter(o => {
    if (o.status !== 'confirmed' && o.status !== 'preparing') return false
    const date = startOfDay(o.eventDate)
    return date && date >= today && date <= weekAhead
  }).length

  return [
    { key: 'quotes', count: quotes, label: plural(quotes, 'quote to price', 'quotes to price'), to: '/provider/quotations?tab=new' },
    { key: 'confirm', count: confirm, label: plural(confirm, 'order to confirm', 'orders to confirm'), to: '/provider/orders?tab=new' },
    { key: 'verify', count: verify, label: plural(verify, 'bank transfer to verify', 'bank transfers to verify'), to: '/provider/orders?tab=payment' },
    { key: 'refunds', count: refunds, label: plural(refunds, 'refund to send', 'refunds to send'), to: '/provider/orders?tab=payment' },
    { key: 'cancelRequests', count: cancelRequests, label: plural(cancelRequests, 'cancellation request', 'cancellation requests'), to: '/provider/orders?tab=active' },
    { key: 'events', count: events, label: plural(events, 'event in the next 7 days', 'events in the next 7 days'), to: '/provider/events' }
  ]
}

export function revenueTotals(orders, now = new Date()) {
  const today = startOfDay(now)
  const weekStart = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY)
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  const totals = { week: 0, month: 0, allTime: 0 }

  for (const order of list(orders)) {
    if (order.paymentStatus !== 'paid' || order.status === 'cancelled') continue
    const amount = Number(order.totalAmount)
    if (!Number.isFinite(amount)) continue
    totals.allTime += amount
    const created = new Date(order.createdAt)
    if (created >= monthStart) totals.month += amount
    if (created >= weekStart) totals.week += amount
  }
  return {
    week: Math.round(totals.week * 100) / 100,
    month: Math.round(totals.month * 100) / 100,
    allTime: Math.round(totals.allTime * 100) / 100
  }
}

export function upcomingEvents(orders, now = new Date(), limit = 5) {
  const today = startOfDay(now)
  return list(orders)
    .filter(order => isOpen(order))
    .map(order => ({ order, date: startOfDay(order.eventDate) }))
    .filter(({ date }) => date && date >= today)
    .sort((a, b) => a.date - b.date)
    .slice(0, limit)
    .map(({ order }) => order)
}

const ORDER = {
  pending: { label: 'New order', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'blue' },
  preparing: { label: 'Preparing', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' }
}

const QUOTATION = {
  pending: { label: 'Needs a quote', tone: 'amber' },
  reviewed: { label: 'Needs a quote', tone: 'amber' },
  quoted: { label: 'Quote sent', tone: 'blue' },
  quotedEdited: { label: 'Updated quote sent', tone: 'blue' },
  accepted: { label: 'Accepted', tone: 'green' },
  rejected: { label: 'Declined', tone: 'red' },
  expired: { label: 'Expired', tone: 'gray' }
}

export const providerOrderStatus = status => ORDER[status] || ORDER.pending
export const providerQuotationStatus = status => QUOTATION[status] || QUOTATION.pending

const NEXT_STEP = {
  pending: { status: 'confirmed', label: 'Confirm order' },
  confirmed: { status: 'preparing', label: 'Start preparing' },
  preparing: { status: 'completed', label: 'Mark completed' }
}

export const nextOrderStep = order => NEXT_STEP[order?.status] || null

// Why "Mark completed" has to wait, matching the server: the payment must be in and the event
// day must have come. '' when it can be completed.
export function completionBlocker(order, now = new Date()) {
  if (order?.paymentStatus !== 'paid') return 'Mark the payment as received first'
  const eventDay = startOfDay(order.eventDate)
  if (eventDay && eventDay > startOfDay(now)) return `You can complete it from ${formatDate(eventDay)}`
  return ''
}

// Order list tabs. Tabs are filters, not partitions: an unconfirmed order with a bank transfer
// to check shows under both "new" and "payment". A cancelled order stays under "payment" while
// its transfer is unchecked or its refund unsent.
const ORDER_TABS = {
  all: () => true,
  new: order => order.status === 'pending',
  active: order => order.status === 'confirmed' || order.status === 'preparing',
  payment: order => ['pending_verification', 'refund_pending'].includes(order.paymentStatus),
  completed: order => order.status === 'completed',
  cancelled: order => order.status === 'cancelled'
}

export const matchesOrderTab = (order, tab) => Boolean(ORDER_TABS[tab]?.(order))

const QUOTATION_TABS = {
  all: () => true,
  new: quotation => quotation.status === 'pending' || quotation.status === 'reviewed',
  sent: quotation => quotation.status === 'quoted' || quotation.status === 'quotedEdited',
  accepted: quotation => quotation.status === 'accepted',
  declined: quotation => quotation.status === 'rejected' || quotation.status === 'expired'
}

export const matchesQuotationTab = (quotation, tab) => Boolean(QUOTATION_TABS[tab]?.(quotation))

// Sending a quote appends the extra-items list and validity date to the message (and older quotes also
// appended internal notes). Strip those before the caterer edits it, so a resend doesn't repeat them.
const GENERATED_QUOTE_PARTS = /\n*(\[Additional Items \/ Quantity Changes\]|Quote Valid Until:|\[Internal Notes\])[\s\S]*$/
export const quoteMessageForEditing = message => String(message || '').replace(GENERATED_QUOTE_PARTS, '').trim()

// Route that opens the seller chat with an order's or quotation's customer, or null if the account is gone
export function customerChatLink(record) {
  const customer = record?.userId
  const userId = String(customer?._id || (typeof customer === 'string' ? customer : '') || '')
  if (!userId) return null
  const userName = record.customerName || customer?.username || 'Customer'
  return { path: '/provider/chat', query: { userId, userName, userRole: 'customer' } }
}
