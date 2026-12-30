// The caterer's sales report for a chosen period
import { formatDate } from '../format.js'
import { providerOrderStatus } from '../providerWork.js'
import { orderRef } from '../providerReports.js'
import { COLORS, PAGE, money, pageSize, drawHeader, drawRunningHeader, drawSectionTitle, tableOptions, finishPages } from './design.js'

const STATUS_COLORS = {
  completed: COLORS.greenDark,
  cancelled: COLORS.red,
  pending: COLORS.amber
}

const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const generatedText = date => `${formatDate(date)}, ${date.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })}`

// Four figures side by side, each in a card with a short note under it
function drawKpis(doc, cards, y) {
  const { width } = pageSize(doc)
  const gap = 4
  const cardWidth = (width - PAGE.margin * 2 - gap * (cards.length - 1)) / cards.length
  cards.forEach(({ label, value, note }, index) => {
    const x = PAGE.margin + (cardWidth + gap) * index
    doc.setFillColor(...(index === 0 ? COLORS.greenTint : COLORS.white))
    doc.setDrawColor(...(index === 0 ? COLORS.greenSoft : COLORS.border))
    doc.roundedRect(x, y, cardWidth, 24, 2.5, 2.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.setTextColor(...COLORS.muted)
    doc.text(label.toUpperCase(), x + 4, y + 6, { charSpace: 0.3 })
    doc.setFontSize(13)
    doc.setTextColor(...COLORS.ink)
    doc.text(value, x + 4, y + 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...COLORS.text)
    doc.text(note, x + 4, y + 19.5)
  })
  return y + 32
}

export function buildSalesReportPdf({ jsPDF, autoTable }, { caterer = {}, periodLabel, generatedAt = new Date(), summary, orders }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const running = { title: 'Sales report', reference: caterer.name }
  const restart = () => drawRunningHeader(doc, running)
  const onLaterPages = page => { if (page.pageNumber > 1) restart() }

  let y = drawHeader(doc, { title: 'Sales report', reference: caterer.name, pill: { text: String(periodLabel || 'All time').toUpperCase() } })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...COLORS.text)
  doc.text([caterer.email, caterer.phone, `Generated ${generatedText(generatedAt)}`].filter(Boolean).join('   ·   '), PAGE.margin, y - 2)
  y += 4

  y = drawKpis(doc, [
    { label: 'Orders', value: String(summary.count), note: `${summary.completed} completed (${percent(summary.completed, summary.count)}%)` },
    { label: 'Booked value', value: money(summary.booked), note: 'Not counting cancelled' },
    { label: 'Paid', value: money(summary.paid), note: `${percent(summary.paid, summary.booked)}% of booked value` },
    { label: 'Average order', value: money(summary.average), note: 'Per booked order' }
  ], y)

  // Status breakdown, with a bar for each share
  y = drawSectionTitle(doc, 'Orders by status', y)
  autoTable(doc, tableOptions(doc, {
    startY: y,
    head: [['STATUS', 'ORDERS', 'SHARE', '']],
    body: summary.byStatus.map(row => [providerOrderStatus(row.status).label, row.count, `${row.percent}%`, row.percent]),
    columnStyles: { 1: { halign: 'right', cellWidth: 22 }, 2: { halign: 'right', cellWidth: 20 }, 3: { cellWidth: 70 } },
    didParseCell: cell => {
      if (cell.column.index === 3 && cell.section === 'body') cell.cell.text = ['']
      if (cell.section === 'head' && (cell.column.index === 1 || cell.column.index === 2)) cell.cell.styles.halign = 'right'
    },
    didDrawCell: cell => {
      if (cell.column.index !== 3 || cell.section !== 'body') return
      const barWidth = cell.cell.width - 10
      const barY = cell.cell.y + cell.cell.height / 2 - 1.5
      doc.setFillColor(...COLORS.surface)
      doc.roundedRect(cell.cell.x + 5, barY, barWidth, 3, 1.5, 1.5, 'F')
      const share = Math.max(0, Math.min(100, Number(cell.cell.raw) || 0))
      if (share > 0) {
        doc.setFillColor(...COLORS.green)
        doc.roundedRect(cell.cell.x + 5, barY, Math.max(3, (barWidth * share) / 100), 3, 1.5, 1.5, 'F')
      }
    },
    willDrawPage: onLaterPages
  }))
  y = doc.lastAutoTable.finalY + 10

  y = drawSectionTitle(doc, 'Top packages by value', y)
  autoTable(doc, tableOptions(doc, {
    startY: y,
    head: [['#', 'PACKAGE', 'ORDERS', 'VALUE', 'AVERAGE']],
    body: summary.topPackages.map((pkg, index) => [index + 1, pkg.name, pkg.count, money(pkg.revenue), money(pkg.count ? pkg.revenue / pkg.count : 0)]),
    columnStyles: { 0: { cellWidth: 10, textColor: COLORS.muted }, 2: { halign: 'right', cellWidth: 20 }, 3: { halign: 'right', cellWidth: 34, fontStyle: 'bold' }, 4: { halign: 'right', cellWidth: 32 } },
    didParseCell: cell => { if (cell.section === 'head' && cell.column.index >= 2) cell.cell.styles.halign = 'right' },
    willDrawPage: onLaterPages
  }))
  y = doc.lastAutoTable.finalY + 10

  // Every order, continuing over as many pages as it needs with the column headings repeated
  if (y > doc.internal.pageSize.getHeight() - 60) {
    doc.addPage()
    y = restart()
  }
  y = drawSectionTitle(doc, `All orders (${orders.length})`, y)
  autoTable(doc, tableOptions(doc, {
    startY: y,
    showHead: 'everyPage',
    head: [['ORDER', 'DATE', 'PACKAGE', 'CUSTOMER', 'PAX', 'AMOUNT', 'STATUS']],
    body: orders.map(order => [
      orderRef(order),
      formatDate(order.eventDate || order.createdAt),
      order.packageName || '—',
      order.customerName || '—',
      order.numberOfPax || 0,
      money(order.totalAmount || 0),
      providerOrderStatus(order.status).label
    ]),
    styles: { ...tableOptions(doc, {}).styles, fontSize: 8 },
    columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 23 }, 4: { halign: 'right', cellWidth: 11 }, 5: { halign: 'right', cellWidth: 25 }, 6: { cellWidth: 20, fontStyle: 'bold' } },
    didParseCell: cell => {
      if (cell.section === 'head' && (cell.column.index === 4 || cell.column.index === 5)) cell.cell.styles.halign = 'right'
      if (cell.section === 'body' && cell.column.index === 6) cell.cell.styles.textColor = STATUS_COLORS[orders[cell.row.index]?.status] || COLORS.text
    },
    willDrawPage: onLaterPages
  }))

  return finishPages(doc, { note: `Sales report for ${caterer.name || 'your business'} · CaterFlow` })
}
