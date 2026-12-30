import { formatRM, formatDate } from './format.js'
import { SERVICE_FEE_RATE, DELIVERY_FEE } from './checkout.js'

const round2 = value => Math.round(value * 100) / 100

export const PAYMENT_METHODS = {
  card: 'Card',
  fpx: 'FPX online banking',
  grabpay: 'GrabPay',
  manual_transfer: 'Bank transfer'
}

export const hasReceipt = order => order?.paymentStatus === 'paid'

// The charges on the receipt. Orders from before the breakdown was stored only have the total,
// so it is worked back out from that (total = subtotal + 5% + RM 50).
export function receiptBreakdown(order) {
  const total = Number(order.totalAmount) || 0
  if (Number.isFinite(order.subtotal) && Number.isFinite(order.serviceFee)) {
    return { subtotal: order.subtotal, serviceFee: order.serviceFee, deliveryFee: order.deliveryFee ?? DELIVERY_FEE, total }
  }
  const subtotal = round2((total - DELIVERY_FEE) / (1 + SERVICE_FEE_RATE))
  return { subtotal, serviceFee: round2(total - DELIVERY_FEE - subtotal), deliveryFee: DELIVERY_FEE, total }
}

export function receiptRows(order) {
  const { subtotal, serviceFee, deliveryFee, total } = receiptBreakdown(order)
  const caterer = (order.providerId && typeof order.providerId === 'object' && order.providerId.businessName) || 'Caterer'
  const event = [formatDate(order.eventDate), order.eventTime].filter(Boolean).join(', ')
  return {
    details: [
      ['Receipt no.', order.orderNumber],
      ['Order date', formatDate(order.createdAt)],
      ['Caterer', caterer],
      ['Billed to', order.customerEmail ? `${order.customerName} (${order.customerEmail})` : order.customerName],
      ['Event', [event, order.location].filter(Boolean).join(' · ')],
      ['Package', `${order.packageName} · ${order.numberOfPax} guests`],
      ['Paid by', PAYMENT_METHODS[order.paymentMethod] || 'Online payment']
    ],
    charges: [
      ['Catering (as quoted)', formatRM(subtotal)],
      [`Service fee (${Math.round(SERVICE_FEE_RATE * 100)}%)`, formatRM(serviceFee)],
      ['Delivery', formatRM(deliveryFee)]
    ],
    total: ['Total paid', formatRM(total)]
  }
}

export const receiptFileName = order => `CaterFlow-receipt-${order.orderNumber}.pdf`

// Builds the PDF in the browser and saves it. jsPDF is loaded only when a receipt is asked for.
export async function downloadReceipt(order) {
  const [{ jsPDF }, { default: autoTable }, { buildReceiptPdf }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    import('./pdf/receiptPdf.js')
  ])
  buildReceiptPdf({ jsPDF, autoTable }, order).save(receiptFileName(order))
}
