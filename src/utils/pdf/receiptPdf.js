// The receipt a customer downloads for a paid order
import { formatDate } from '../format.js'
import { receiptBreakdown, PAYMENT_METHODS } from '../receipt.js'
import { SERVICE_FEE_RATE } from '../checkout.js'
import { money, drawHeader, drawInfoStrip, drawParties, drawSectionTitle, tableOptions, drawTotals, drawTextBlock, finishPages } from './design.js'

export function buildReceiptPdf({ jsPDF, autoTable }, order) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const { subtotal, serviceFee, deliveryFee, total } = receiptBreakdown(order)
  const caterer = (order.providerId && typeof order.providerId === 'object' && order.providerId.businessName) || 'Caterer'

  let y = drawHeader(doc, { title: 'Receipt', reference: order.orderNumber, pill: { text: 'PAID' } })
  y = drawInfoStrip(doc, [
    ['Receipt no.', order.orderNumber],
    ['Order date', formatDate(order.createdAt)],
    ['Paid by', PAYMENT_METHODS[order.paymentMethod] || 'Online payment'],
    ['Amount paid', money(total)]
  ], y)
  y = drawParties(doc, [
    { label: 'Billed to', name: order.customerName, lines: [order.customerEmail, order.customerPhone] },
    { label: 'Caterer', name: caterer, lines: [`Event on ${[formatDate(order.eventDate), order.eventTime].filter(Boolean).join(', ')}`, order.location] }
  ], y)

  y = drawSectionTitle(doc, 'Charges', y)
  autoTable(doc, tableOptions(doc, {
    startY: y,
    head: [['DESCRIPTION', 'AMOUNT']],
    body: [
      [`${order.packageName || 'Catering'} · ${order.numberOfPax || 0} guests (as quoted)`, money(subtotal)],
      [`Service fee (${Math.round(SERVICE_FEE_RATE * 100)}%)`, money(serviceFee)],
      ['Delivery', money(deliveryFee)]
    ],
    columnStyles: { 1: { halign: 'right', cellWidth: 40 } },
    didParseCell: cell => { if (cell.section === 'head' && cell.column.index === 1) cell.cell.styles.halign = 'right' }
  }))
  y = drawTotals(doc, [], ['Total paid', money(total)], doc.lastAutoTable.finalY + 8)

  drawTextBlock(doc, {
    title: 'Thank you',
    text: `Thank you for booking with CaterFlow. Keep this receipt for your records. For anything about the event itself, message ${caterer} from My orders.`,
    y,
    onNewPage: () => 27
  })
  return finishPages(doc)
}
