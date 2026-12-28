import { describe, it, expect } from 'vitest'
import { dateInputValue, ordersInRange, reportSummary, ordersToCsv } from '../providerReports.js'

const orders = [
  { _id: 'a1', orderNumber: 'ORD-1', packageName: 'Kenduri', customerName: 'Aisyah', numberOfPax: 100, totalAmount: 1000, status: 'completed', paymentStatus: 'paid', eventDate: '2026-12-05T00:00:00.000Z' },
  { _id: 'a2', orderNumber: 'ORD-2', packageName: 'Kenduri', customerName: 'Ben', numberOfPax: 50, totalAmount: 500, status: 'confirmed', paymentStatus: 'pending', eventDate: '2026-12-20T00:00:00.000Z' },
  { _id: 'a3', orderNumber: 'ORD-3', packageName: 'Hi-Tea', customerName: 'Chen', numberOfPax: 30, totalAmount: 300, status: 'cancelled', paymentStatus: 'refunded', eventDate: '2026-12-10T00:00:00.000Z' },
  { _id: 'a4', packageName: null, customerName: 'Dina', totalAmount: null, status: 'pending', paymentStatus: 'pending', createdAt: '2026-11-02T03:00:00.000Z' }
]

describe('dateInputValue', () => {
  it('formats the local calendar day, not the UTC one', () => {
    expect(dateInputValue(new Date(2026, 11, 28, 0, 30))).toBe('2026-12-28')
    expect(dateInputValue(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05')
  })
})

describe('ordersInRange', () => {
  it('keeps orders whose event day (or created day) falls inside the range, both ends included', () => {
    const ids = ordersInRange(orders, '2026-12-05', '2026-12-10').map(o => o._id)
    expect(ids).toEqual(['a1', 'a3'])
  })

  it('treats an empty end as open', () => {
    expect(ordersInRange(orders, '', '').length).toBe(4)
    expect(ordersInRange(orders, '2026-12-11', '').map(o => o._id)).toEqual(['a2'])
    expect(ordersInRange(orders, '', '2026-11-30').map(o => o._id)).toEqual(['a4'])
  })
})

describe('reportSummary', () => {
  it('adds up booked and paid value, leaving cancelled orders out', () => {
    const s = reportSummary(orders)
    expect(s.count).toBe(4)
    expect(s.booked).toBe(1500)
    expect(s.paid).toBe(1000)
    expect(s.average).toBe(500)
    expect(s.completed).toBe(1)
  })

  it('counts orders by status and ranks packages by booked value', () => {
    const s = reportSummary(orders)
    expect(s.byStatus).toEqual([
      { status: 'pending', count: 1, percent: 25 },
      { status: 'confirmed', count: 1, percent: 25 },
      { status: 'completed', count: 1, percent: 25 },
      { status: 'cancelled', count: 1, percent: 25 }
    ])
    expect(s.topPackages).toEqual([
      { name: 'Kenduri', count: 2, revenue: 1500 },
      { name: 'Package removed', count: 1, revenue: 0 }
    ])
  })

  it('is all zeros with no orders', () => {
    expect(reportSummary([])).toEqual({ count: 0, booked: 0, paid: 0, average: 0, completed: 0, byStatus: [], topPackages: [] })
  })
})

describe('ordersToCsv', () => {
  it('writes a header and one quoted row per order', () => {
    const csv = ordersToCsv([{ orderNumber: 'ORD-9', customerName: 'Lee, "Boss" #1', numberOfPax: 20, totalAmount: 99.5, status: 'confirmed', paymentStatus: 'paid', eventDate: '2026-12-05T00:00:00.000Z', packageName: 'Kenduri' }])
    const [header, row] = csv.trim().split('\r\n')
    expect(header).toBe('"Order","Event date","Customer","Package","Guests","Amount (RM)","Status","Payment"')
    expect(row).toBe('"ORD-9","5 Dec 2026","Lee, ""Boss"" #1","Kenduri","20","99.50","Confirmed","Paid"')
  })

  it('neutralises cells that a spreadsheet would run as a formula', () => {
    const row = ordersToCsv([{ orderNumber: 'X', customerName: '=HYPERLINK("x")', totalAmount: 1, status: 'pending' }]).trim().split('\r\n')[1]
    expect(row).toContain(`"'=HYPERLINK(""x"")"`)
  })
})
