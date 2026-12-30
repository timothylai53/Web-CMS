// The quotation PDF a caterer sends with a price. The page gathers the numbers; this lays them out.
import { COLORS, PAGE, money, drawHeader, drawRunningHeader, drawInfoStrip, drawParties, drawSectionTitle, tableOptions, drawTotals, drawTextBlock, drawFinePrint, finishPages } from './design.js'

const round2 = value => Math.round((Number(value) || 0) * 100) / 100

// The number customers see in the app (QR-YYYYMMDD-NNN)
export const quoteRef = quotation => quotation?.quotationId || `#${String(quotation?._id || '').slice(-6).toUpperCase()}`

// The priced lines and how they reach the total. A price the caterer typed in that differs from the
// package's own pricing shows as a "Price adjustment", so the lines always add up to the total.
export function quotePriceLines({ breakdown = {}, additionalItems = [], quotedTotal, packageName, guests }) {
  const items = []
  const listPrice = round2(breakdown.originalPackageSubtotal)
  const discounted = round2(breakdown.discountedPackageSubtotal)
  const pax = Number(guests) || 0
  items.push({
    description: `${packageName || 'Catering'} package`,
    unitPrice: pax > 0 ? round2(listPrice / pax) : listPrice,
    qty: pax > 0 ? pax : 1,
    amount: listPrice
  })
  if (discounted !== listPrice) {
    items.push({ description: discounted < listPrice ? 'Volume discount' : 'Extra guests', unitPrice: null, qty: null, amount: round2(discounted - listPrice) })
  }
  const waiters = round2(breakdown.waiterServiceSubtotal)
  if (waiters > 0) {
    const qty = Number(breakdown.waiterQuantityUsed) || 1
    items.push({ description: 'Waiter service', unitPrice: round2(waiters / qty), qty, amount: waiters })
  }
  const venue = round2(breakdown.venueServiceSubtotal)
  if (venue > 0) items.push({ description: 'Venue service', unitPrice: venue, qty: 1, amount: venue })
  additionalItems.forEach(item => {
    const qty = Math.max(1, Number(item.quantity) || 1)
    items.push({ description: item.name, unitPrice: round2(item.total / qty), qty, amount: round2(item.total) })
  })

  const subtotal = round2(items.reduce((sum, item) => sum + item.amount, 0))
  const total = round2(quotedTotal)
  return { items, subtotal, adjustment: round2(total - subtotal), total }
}

const TERMS = [
  '1. This quotation is valid until the date shown above.',
  '2. The booking is confirmed once the quote is accepted and paid in CaterFlow.',
  '3. Changes asked for after acceptance may change the price.'
]

export function buildQuotationPdf({ jsPDF, autoTable }, data) {
  const { quotation, caterer = {}, customer = {}, event = {}, packageName, guests, issuedText, validUntilText, requirements = [], message } = data
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const ref = quoteRef(quotation)
  const running = { title: 'Quotation', reference: ref }
  const restart = () => drawRunningHeader(doc, running)

  let y = drawHeader(doc, {
    title: 'Quotation',
    reference: ref,
    pill: validUntilText ? { text: `VALID UNTIL ${String(validUntilText).toUpperCase()}`, color: COLORS.amber, background: COLORS.amberTint } : null
  })
  y = drawInfoStrip(doc, [
    ['Quote no.', ref],
    ['Issued', issuedText],
    ['Event', [event.date, event.time].filter(Boolean).join(', ')],
    ['Guests', guests ? `${guests} pax` : '—']
  ], y)
  y = drawParties(doc, [
    { label: 'From', name: caterer.name, lines: [caterer.phone, caterer.email, caterer.address] },
    { label: 'Prepared for', name: customer.name, lines: [customer.email, customer.phone, event.location && `Event at ${event.location}`] }
  ], y)

  const lines = quotePriceLines(data)
  y = drawSectionTitle(doc, 'Price', y)
  autoTable(doc, tableOptions(doc, {
    startY: y,
    head: [['DESCRIPTION', 'UNIT PRICE', 'QTY', 'AMOUNT']],
    body: lines.items.map(item => [item.description, item.unitPrice == null ? '' : money(item.unitPrice), item.qty ?? '', money(item.amount)]),
    columnStyles: { 1: { halign: 'right', cellWidth: 32 }, 2: { halign: 'center', cellWidth: 18 }, 3: { halign: 'right', cellWidth: 34, fontStyle: 'bold' } },
    didParseCell: cell => {
      if (cell.section === 'head' && cell.column.index > 0) cell.cell.styles.halign = cell.column.index === 2 ? 'center' : 'right'
      if (cell.section === 'body' && cell.column.index === 3 && String(cell.cell.raw).startsWith('-')) cell.cell.styles.textColor = COLORS.greenDark
    },
    willDrawPage: page => { if (page.pageNumber > 1) restart() }
  }))
  y = doc.lastAutoTable.finalY + 6

  const totalLines = [['Subtotal', money(lines.subtotal)]]
  if (lines.adjustment !== 0) totalLines.push(['Price adjustment', money(lines.adjustment)])
  if (y + 40 > doc.internal.pageSize.getHeight() - PAGE.footer) {
    doc.addPage()
    y = restart()
  }
  y = drawTotals(doc, totalLines, ['Total', money(lines.total)], y + 2)

  const wanted = requirements.filter(group => Array.isArray(group.items) && group.items.length)
  if (wanted.length) {
    y = drawSectionTitle(doc, "Customer's requests", y)
    autoTable(doc, tableOptions(doc, {
      startY: y,
      head: [['FOR', 'DETAILS']],
      body: wanted.map(group => [group.name, group.items.join('\n')]),
      columnStyles: { 0: { cellWidth: 40, fontStyle: 'bold' } },
      willDrawPage: page => { if (page.pageNumber > 1) restart() }
    }))
    y = doc.lastAutoTable.finalY + 8
  }

  y = drawTextBlock(doc, { title: 'Message from the caterer', text: message || '—', y, onNewPage: restart })
  drawFinePrint(doc, { title: 'Terms', lines: TERMS, y, onNewPage: restart })

  return finishPages(doc, { note: `Quotation from ${caterer.name || 'the caterer'} via CaterFlow` })
}
