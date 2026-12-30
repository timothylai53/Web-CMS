// The shared look of every CaterFlow PDF (receipt, quotation, sales report): the storefront's
// green and slate colours, the logo, a header, label/value strips, tables, a totals block and a
// footer drawn once per page. Every function takes a jsPDF document; nothing here loads jsPDF.

import { formatRM } from '../format.js'

// The storefront tokens (src/styles/tokens.css) as RGB
export const COLORS = {
  green: [22, 163, 74],
  greenDark: [21, 128, 61],
  greenTint: [236, 253, 243],
  greenSoft: [220, 252, 231],
  ink: [15, 23, 42],
  text: [71, 85, 105],
  muted: [100, 116, 139],
  border: [226, 232, 240],
  surface: [248, 250, 252],
  white: [255, 255, 255],
  amber: [217, 119, 6],
  amberTint: [255, 247, 237],
  red: [220, 38, 38]
}

export const PAGE = { margin: 16, footer: 14 }

const fill = (doc, color) => doc.setFillColor(...color)
const stroke = (doc, color) => doc.setDrawColor(...color)
const ink = (doc, color) => doc.setTextColor(...color)
const font = (doc, style, size) => {
  doc.setFont('helvetica', style)
  doc.setFontSize(size)
}

// 'RM 1,234.00', and '-RM 330.00' for money taken off
export const money = value => (Number(value) < 0 ? `-${formatRM(Math.abs(Number(value)))}` : formatRM(value))

export const pageSize = doc => ({ width: doc.internal.pageSize.getWidth(), height: doc.internal.pageSize.getHeight() })

// The logo: a green rounded square with a serving dome, then "Cater" in ink and "Flow" in green
export function drawLogo(doc, x, y, size = 9) {
  fill(doc, COLORS.green)
  doc.roundedRect(x, y, size, size, size * 0.24, size * 0.24, 'F')
  const s = size / 24
  const at = (px, py) => [x + px * s, y + py * s]
  stroke(doc, COLORS.white)
  doc.setLineWidth(size * 0.075)
  doc.setLineCap('round')
  // Dome: a half circle from (5,17) to (19,17) around (12,17)
  const [cx, cy] = at(12, 17)
  const r = 7 * s
  const k = 0.5523 * r
  doc.lines([[0, -k, r - k, -r, r, -r], [k, 0, r, r - k, r, r]], cx - r, cy, [1, 1], 'S', false)
  doc.line(...at(4, 17), ...at(20, 17))
  doc.line(...at(12, 7), ...at(12, 5))
  doc.line(...at(3, 20), ...at(21, 20))
  doc.setLineCap('butt')
  doc.setLineWidth(0.2)

  const textX = x + size + 2.6
  const baseline = y + size * 0.72
  font(doc, 'bold', size * 1.75)
  ink(doc, COLORS.ink)
  doc.text('Cater', textX, baseline)
  ink(doc, COLORS.green)
  doc.text('Flow', textX + doc.getTextWidth('Cater'), baseline)
  return textX + doc.getTextWidth('CaterFlow')
}

// A small rounded label such as "PAID" or "Valid until 6 Jan 2027", right-aligned at x
export function drawPill(doc, text, rightX, y, { color = COLORS.greenDark, background = COLORS.greenSoft } = {}) {
  font(doc, 'bold', 7.5)
  const width = doc.getTextWidth(text) + 6
  fill(doc, background)
  doc.roundedRect(rightX - width, y - 4, width, 6, 3, 3, 'F')
  ink(doc, color)
  doc.text(text, rightX - width / 2, y, { align: 'center' })
}

// The top of the first page: a thin green band, the logo, and the document title on the right.
// Returns the y where content can start.
export function drawHeader(doc, { title, reference, pill, tagline = 'Catering marketplace' }) {
  const { width } = pageSize(doc)
  const { margin } = PAGE
  fill(doc, COLORS.green)
  doc.rect(0, 0, width, 2.5, 'F')

  drawLogo(doc, margin, 11)
  font(doc, 'normal', 8)
  ink(doc, COLORS.muted)
  doc.text(tagline, margin, 25.5)

  font(doc, 'bold', 22)
  ink(doc, COLORS.ink)
  doc.text(title, width - margin, 18.5, { align: 'right' })
  if (reference) {
    font(doc, 'normal', 9)
    ink(doc, COLORS.text)
    doc.text(reference, width - margin, 25, { align: 'right' })
  }
  if (pill) drawPill(doc, pill.text, width - margin, 32.5, pill)

  stroke(doc, COLORS.border)
  doc.setLineWidth(0.3)
  doc.line(margin, 37, width - margin, 37)
  return 45
}

// A slimmer header for the pages after the first
export function drawRunningHeader(doc, { title, reference }) {
  const { width } = pageSize(doc)
  const { margin } = PAGE
  fill(doc, COLORS.green)
  doc.rect(0, 0, width, 2.5, 'F')
  drawLogo(doc, margin, 8, 6.5)
  font(doc, 'bold', 10)
  ink(doc, COLORS.ink)
  doc.text([title, reference].filter(Boolean).join('  ·  '), width - margin, 13, { align: 'right' })
  stroke(doc, COLORS.border)
  doc.line(margin, 19, width - margin, 19)
  return 27
}

// A small green capital-letter heading for a section. Returns the y below it.
export function drawSectionTitle(doc, text, y) {
  font(doc, 'bold', 8)
  ink(doc, COLORS.green)
  doc.text(text.toUpperCase(), PAGE.margin, y, { charSpace: 0.4 })
  return y + 4
}

// A light box of label/value pairs side by side (receipt no., dates, payment...). Returns the y below it.
export function drawInfoStrip(doc, pairs, y) {
  const { width } = pageSize(doc)
  const { margin } = PAGE
  const boxWidth = width - margin * 2
  const column = boxWidth / pairs.length
  const lineSets = pairs.map(([, value]) => {
    font(doc, 'bold', 10)
    return doc.splitTextToSize(String(value ?? '—'), column - 8)
  })
  const height = 13 + (Math.max(...lineSets.map(lines => lines.length)) - 1) * 4.6
  fill(doc, COLORS.surface)
  stroke(doc, COLORS.border)
  doc.roundedRect(margin, y, boxWidth, height, 2.5, 2.5, 'FD')
  pairs.forEach(([label], index) => {
    const x = margin + 5 + column * index
    font(doc, 'bold', 7)
    ink(doc, COLORS.muted)
    doc.text(String(label).toUpperCase(), x, y + 5.5, { charSpace: 0.3 })
    font(doc, 'bold', 10)
    ink(doc, COLORS.ink)
    doc.text(lineSets[index], x, y + 10.5)
  })
  return y + height + 8
}

// Two side-by-side cards, e.g. "From" and "Prepared for": a heading, a name and detail lines.
export function drawParties(doc, parties, y) {
  const { width } = pageSize(doc)
  const { margin } = PAGE
  const gap = 6
  const cardWidth = (width - margin * 2 - gap) / parties.length
  const prepared = parties.map(({ lines = [] }) => {
    font(doc, 'normal', 9)
    return lines.filter(Boolean).flatMap(line => doc.splitTextToSize(String(line), cardWidth - 10))
  })
  const height = 20 + Math.max(...prepared.map(lines => lines.length)) * 4.4
  parties.forEach(({ label, name }, index) => {
    const x = margin + (cardWidth + gap) * index
    stroke(doc, COLORS.border)
    fill(doc, COLORS.white)
    doc.roundedRect(x, y, cardWidth, height, 2.5, 2.5, 'FD')
    font(doc, 'bold', 7)
    ink(doc, COLORS.green)
    doc.text(String(label).toUpperCase(), x + 5, y + 6.5, { charSpace: 0.3 })
    font(doc, 'bold', 11)
    ink(doc, COLORS.ink)
    doc.text(doc.splitTextToSize(String(name || '—'), cardWidth - 10)[0], x + 5, y + 12.5)
    font(doc, 'normal', 9)
    ink(doc, COLORS.text)
    doc.text(prepared[index], x + 5, y + 18)
  })
  return y + height + 8
}

// Table styling for jspdf-autotable: clean rows with hairlines, a soft header, money right-aligned
export function tableOptions(doc, options) {
  const { margin } = PAGE
  return {
    theme: 'plain',
    margin: { left: margin, right: margin, top: 27, bottom: PAGE.footer + 8 },
    styles: { font: 'helvetica', fontSize: 9, textColor: COLORS.ink, cellPadding: { top: 2.8, bottom: 2.8, left: 3, right: 3 }, lineColor: COLORS.border, lineWidth: { bottom: 0.2 }, overflow: 'linebreak' },
    headStyles: { fillColor: COLORS.surface, textColor: COLORS.muted, fontStyle: 'bold', fontSize: 7.5, lineWidth: { bottom: 0.3 }, lineColor: COLORS.border },
    ...options
  }
}

// The totals on the right: lines, then the total in a green box. Returns the y below it.
export function drawTotals(doc, lines, total, y) {
  const { width } = pageSize(doc)
  const { margin } = PAGE
  const boxWidth = 86
  const left = width - margin - boxWidth
  const right = width - margin
  font(doc, 'normal', 9.5)
  lines.forEach(([label, value]) => {
    ink(doc, COLORS.text)
    doc.text(label, left + 4, y)
    ink(doc, String(value).startsWith('-') ? COLORS.greenDark : COLORS.ink)
    doc.text(String(value), right - 4, y, { align: 'right' })
    y += 6
  })
  y += 1
  fill(doc, COLORS.greenTint)
  stroke(doc, COLORS.greenSoft)
  doc.roundedRect(left, y - 1, boxWidth, 12, 2.5, 2.5, 'FD')
  font(doc, 'bold', 10)
  ink(doc, COLORS.greenDark)
  doc.text(total[0], left + 4, y + 6.6)
  font(doc, 'bold', 14)
  ink(doc, COLORS.ink)
  doc.text(total[1], right - 4, y + 7, { align: 'right' })
  return y + 19
}

// A titled box of text (a message, notes, terms). Moves to a new page first if it won't fit.
export function drawTextBlock(doc, { title, text, y, onNewPage }) {
  const { width, height } = pageSize(doc)
  const { margin } = PAGE
  font(doc, 'normal', 9.5)
  const lines = doc.splitTextToSize(String(text || '—'), width - margin * 2 - 10)
  const boxHeight = lines.length * 4.6 + 7
  if (y + boxHeight + 8 > height - PAGE.footer - 6) {
    doc.addPage()
    y = onNewPage()
  }
  y = drawSectionTitle(doc, title, y)
  fill(doc, COLORS.surface)
  stroke(doc, COLORS.border)
  doc.roundedRect(margin, y, width - margin * 2, boxHeight, 2.5, 2.5, 'FD')
  font(doc, 'normal', 9.5)
  ink(doc, COLORS.text)
  doc.text(lines, margin + 5, y + 6)
  return y + boxHeight + 8
}

// Small print under a heading, without a box (terms and conditions). Moves to a new page if it won't fit.
export function drawFinePrint(doc, { title, lines, y, onNewPage }) {
  const { width, height } = pageSize(doc)
  const { margin } = PAGE
  font(doc, 'normal', 8)
  const wrapped = lines.flatMap(line => doc.splitTextToSize(line, width - margin * 2))
  if (y + 4 + wrapped.length * 3.8 > height - PAGE.footer - 4) {
    doc.addPage()
    y = onNewPage()
  }
  y = drawSectionTitle(doc, title, y)
  font(doc, 'normal', 8)
  ink(doc, COLORS.muted)
  doc.text(wrapped, margin, y + 1.5, { lineHeightFactor: 1.6 })
  return y + wrapped.length * 3.8 + 6
}

// The footer on every page, drawn once at the end so each page has exactly one "Page x of y"
export function finishPages(doc, { note = 'CaterFlow · Catering marketplace', runningHeader } = {}) {
  const { width, height } = pageSize(doc)
  const { margin } = PAGE
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    if (page > 1 && runningHeader) drawRunningHeader(doc, runningHeader)
    stroke(doc, COLORS.border)
    doc.setLineWidth(0.3)
    doc.line(margin, height - PAGE.footer, width - margin, height - PAGE.footer)
    font(doc, 'normal', 7.5)
    ink(doc, COLORS.muted)
    doc.text(note, margin, height - PAGE.footer + 5)
    doc.text(`Page ${page} of ${pages}`, width - margin, height - PAGE.footer + 5, { align: 'right' })
  }
  return doc
}
