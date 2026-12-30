// Customer-facing wording and badge tones for order, payment and quotation states.
const ORDER = {
  pending: { label: 'Awaiting confirmation', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'blue' },
  preparing: { label: 'Being prepared', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' }
}

const PAYMENT = {
  pending: { label: 'Payment pending', tone: 'amber' },
  pending_verification: { label: 'Verifying payment', tone: 'amber' },
  paid: { label: 'Paid', tone: 'green' },
  refund_pending: { label: 'Refund on its way', tone: 'amber' },
  refunded: { label: 'Refunded', tone: 'gray' }
}

const QUOTATION = {
  pending: { label: 'Awaiting quote', tone: 'amber' },
  reviewed: { label: 'Awaiting quote', tone: 'amber' },
  quoted: { label: 'Quote received', tone: 'blue' },
  quotedEdited: { label: 'Updated quote', tone: 'blue' },
  accepted: { label: 'Accepted', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  expired: { label: 'Expired', tone: 'gray' }
}

export const orderStatus = (status) => ORDER[status] || ORDER.pending
export const paymentStatus = (status) => PAYMENT[status] || PAYMENT.pending
export const quotationStatus = (status) => QUOTATION[status] || QUOTATION.pending

export function orderTab(status) {
  if (status === 'completed' || status === 'cancelled') return status
  return 'active'
}

export function quotationTab(status) {
  if (status === 'quoted' || status === 'quotedEdited') return 'quoted'
  if (status === 'accepted' || status === 'rejected') return status
  // Never priced before the event day: closed, alongside the declined ones
  if (status === 'expired') return 'rejected'
  return 'awaiting'
}
