import { formatRM, formatDate } from './format.js'
import { SERVICE_FEE_RATE, DELIVERY_FEE } from './checkout.js'

const round2 = value => Math.round(value * 100) / 100

const PAYMENT_METHODS = {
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
  const { jsPDF } = await import('jspdf')
  const { details, charges, total } = receiptRows(order)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const width = doc.internal.pageSize.getWidth()
  const margin = 18
  const right = width - margin

  doc.setFillColor(30, 58, 138)
  doc.rect(0, 0, width, 30, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('CaterFlow', margin, 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text('Catering marketplace', margin, 20)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text('RECEIPT', right, 15, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text('Paid in full', right, 21, { align: 'right' })

  doc.setTextColor(15, 23, 42)
  let y = 44
  doc.setFontSize(10)
  for (const [label, value] of details) {
    doc.setFont('helvetica', 'bold')
    doc.text(label, margin, y)
    doc.setFont('helvetica', 'normal')
    const lines = doc.splitTextToSize(String(value || '—'), right - margin - 40)
    doc.text(lines, margin + 40, y)
    y += 6 * lines.length + 1
  }

  y += 6
  doc.setFillColor(241, 245, 249)
  doc.rect(margin, y - 5, right - margin, 8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.text('Charges', margin + 3, y)
  doc.text('Amount', right - 3, y, { align: 'right' })
  y += 9
  doc.setFont('helvetica', 'normal')
  for (const [label, value] of charges) {
    doc.text(label, margin + 3, y)
    doc.text(value, right - 3, y, { align: 'right' })
    y += 7
  }
  doc.setDrawColor(203, 213, 225)
  doc.line(margin, y - 3, right, y - 3)
  y += 4
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(total[0], margin + 3, y)
  doc.text(total[1], right - 3, y, { align: 'right' })

  doc.setFont('helvetica', 'italic')
  doc.setFontSize(8.5)
  doc.setTextColor(100, 116, 139)
  doc.text('Thank you for booking with CaterFlow. Keep this receipt for your records.', margin, 280)

  doc.save(receiptFileName(order))
}
