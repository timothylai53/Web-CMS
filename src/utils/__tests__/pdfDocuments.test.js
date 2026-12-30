import { describe, it, expect } from 'vitest'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { money } from '../pdf/design.js'
import { quoteRef, quotePriceLines, buildQuotationPdf } from '../pdf/quotationPdf.js'
import { buildReceiptPdf } from '../pdf/receiptPdf.js'
import { buildSalesReportPdf } from '../pdf/salesReportPdf.js'

const pdf = { jsPDF, autoTable }
// jsPDF writes text uncompressed as "(text) Tj", so the raw output can be searched
const textOf = doc => doc.output()
const count = (haystack, needle) => haystack.split(needle).length - 1

describe('money in PDFs', () => {
  it('shows ringgit with thousands, and a minus for money taken off', () => {
    expect(money(4775)).toBe('RM 4,775.00')
    expect(money(-330)).toBe('-RM 330.00')
  })
})

describe('quotation', () => {
  const breakdown = { originalPackageSubtotal: 2700, discountedPackageSubtotal: 2700, waiterServiceSubtotal: 480, waiterQuantityUsed: 6, venueServiceSubtotal: 0, packageSubtotal: 3180 }

  it('is referred to by the quote number customers see', () => {
    expect(quoteRef({ quotationId: 'QR-20261230-003', _id: '6b34bf0a3dd70602' })).toBe('QR-20261230-003')
    expect(quoteRef({ _id: '6b34bf0a3dd70602' })).toBe('#D70602')
  })

  it('shows a caterer\'s own price as an adjustment, so the lines add up to the total', () => {
    const lines = quotePriceLines({ breakdown, additionalItems: [], quotedTotal: 2850, packageName: 'Kenduri Klasik', guests: 150 })
    expect(lines.items.map(item => item.description)).toEqual(['Kenduri Klasik package', 'Waiter service'])
    expect(lines.subtotal).toBe(3180)
    expect(lines.adjustment).toBe(-330)
    expect(lines.total).toBe(2850)
    expect(lines.items.reduce((sum, item) => sum + item.amount, 0) + lines.adjustment).toBe(lines.total)
  })

  it('lists a volume discount and extra items on their own lines', () => {
    const lines = quotePriceLines({
      breakdown: { ...breakdown, discountedPackageSubtotal: 2400, packageSubtotal: 2880 },
      additionalItems: [{ name: 'Satay station', quantity: 2, total: 300 }],
      quotedTotal: 3180, packageName: 'Kenduri Klasik', guests: 150
    })
    expect(lines.items.map(item => [item.description, item.amount])).toEqual([
      ['Kenduri Klasik package', 2700], ['Volume discount', -300], ['Waiter service', 480], ['Satay station', 300]
    ])
    expect(lines.adjustment).toBe(0)
  })

  const quoteData = (overrides = {}) => ({
    quotation: { quotationId: 'QR-20261230-003', _id: '6b34bf0a3dd70602' },
    caterer: { name: 'Dapur Mak Long', phone: '013-2221100', email: 'maklong@demo.caterflow.local', address: 'No. 8, Jalan Kenari 3, Shah Alam' },
    customer: { name: 'Priya Nair', email: 'priya@demo.caterflow.local', phone: '017-5566778' },
    event: { date: '29 Jan 2027', time: '19:00', location: 'Taman Tun Dr Ismail, Kuala Lumpur' },
    packageName: 'Kenduri Klasik', guests: 150, breakdown, additionalItems: [], quotedTotal: 2850,
    issuedText: '30 Dec 2026', validUntilText: '6 Jan 2027',
    requirements: [{ name: 'Dietary', items: ['No beef', 'Two vegetarian tables'] }],
    message: 'Thank you for considering Dapur Mak Long.',
    ...overrides
  })

  it('carries the quote number, the adjusted total and each page number once', () => {
    const text = textOf(buildQuotationPdf(pdf, quoteData()))
    expect(text).toContain('(QR-20261230-003)')
    expect(text).not.toContain('3DD70602')
    expect(text).toContain('(-RM 330.00)')
    expect(text).toContain('(RM 2,850.00)')
    expect(text).toContain('(No beef)')
    expect(text).not.toMatch(/Internal Notes/i)
    const pages = Number(/\(Page 1 of (\d+)\)/.exec(text)[1])
    for (let page = 1; page <= pages; page += 1) expect(count(text, `(Page ${page} of ${pages})`)).toBe(1)
  })

  it('a long message flows onto a second page with a single footer each', () => {
    const doc = buildQuotationPdf(pdf, quoteData({ message: 'We will bring everything needed. '.repeat(120) }))
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    const text = textOf(doc)
    const pages = doc.getNumberOfPages()
    for (let page = 1; page <= pages; page += 1) expect(count(text, `(Page ${page} of ${pages})`)).toBe(1)
    expect(count(text, '(Page 1 of')).toBe(1)
  })
})

describe('receipt', () => {
  const order = {
    orderNumber: 'ORD-20261230-015', createdAt: '2026-11-29T08:00:00Z', eventDate: '2026-12-13', eventTime: '12:00',
    location: '22, Jalan SS2/64, Petaling Jaya', packageName: '8-Course Banquet Table', numberOfPax: 10,
    customerName: 'Daniel Tan', customerEmail: 'daniel@demo.caterflow.local', paymentMethod: 'manual_transfer',
    paymentStatus: 'paid', totalAmount: 1402.4, providerId: { businessName: 'Golden Dragon Banquet' }
  }

  it('shows the order, both parties and the charges adding up to the total', () => {
    const text = textOf(buildReceiptPdf(pdf, order))
    for (const piece of ['(ORD-20261230-015)', '(Golden Dragon Banquet)', '(Daniel Tan)', '(RM 1,288.00)', '(RM 64.40)', '(RM 50.00)', '(RM 1,402.40)', '(PAID)']) {
      expect(text).toContain(piece)
    }
    expect(count(text, '(Page 1 of 1)')).toBe(1)
  })
})

describe('sales report', () => {
  const orders = Array.from({ length: 40 }, (_, index) => ({
    _id: `o${index}`, orderNumber: `ORD-20261230-${String(index).padStart(3, '0')}`, eventDate: '2026-12-18',
    packageName: index % 2 ? 'Majlis Nikah Set' : 'Kenduri Klasik', customerName: 'Aisyah Rahman binti Abdullah',
    numberOfPax: 300, totalAmount: 4775, status: index % 3 ? 'completed' : 'confirmed', paymentStatus: 'paid'
  }))
  const summary = {
    count: 40, booked: 191000, paid: 191000, average: 4775, completed: 26,
    byStatus: [{ status: 'confirmed', count: 14, percent: 35 }, { status: 'completed', count: 26, percent: 65 }],
    topPackages: [{ name: 'Majlis Nikah Set', count: 20, revenue: 95500 }, { name: 'Kenduri Klasik', count: 20, revenue: 95500 }]
  }
  const doc = buildSalesReportPdf(pdf, {
    caterer: { name: 'Dapur Mak Long', email: 'maklong@demo.caterflow.local', phone: '013-2221100' },
    periodLabel: 'All time', generatedAt: new Date('2026-12-30T09:13:00Z'), summary, orders
  })
  const text = textOf(doc)

  it('writes every amount in ringgit and never cuts names short', () => {
    expect(text).toContain('(RM 191,000.00)')
    expect(text).toContain('(RM 4,775.00)')
    expect(text).not.toMatch(/\(4775\)/)
    expect(text).toContain('Aisyah Rahman')
    expect(text).toContain('(Majlis Nikah Set)')
    expect(text).not.toMatch(/\(Majlis Nikah S\)/)
  })

  it('runs over several pages with one footer per page', () => {
    const pages = doc.getNumberOfPages()
    expect(pages).toBeGreaterThan(1)
    for (let page = 1; page <= pages; page += 1) expect(count(text, `(Page ${page} of ${pages})`)).toBe(1)
  })
})
