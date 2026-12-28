// Numbers and exports for the provider Reports page. Orders are dated by their event day,
// falling back to when they were placed.
import { formatDate } from './format.js'
import { providerOrderStatus } from './providerWork.js'
import { paymentStatus } from './statusLabels.js'

const STATUS_ORDER = ['pending', 'confirmed', 'preparing', 'completed', 'cancelled']
const amount = order => {
  const value = Number(order?.totalAmount)
  return Number.isFinite(value) ? value : 0
}
const round2 = value => Math.round((value + Number.EPSILON) * 100) / 100
const pad = number => String(number).padStart(2, '0')

// 'YYYY-MM-DD' for a date input, using the local calendar day.
export function dateInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const orderDay = order => {
  const date = new Date(order?.eventDate || order?.createdAt)
  return Number.isNaN(date.getTime()) ? '' : dateInputValue(date)
}

// Orders whose day is between `from` and `to` ('YYYY-MM-DD', both included; empty means open).
export function ordersInRange(orders, from, to) {
  return (Array.isArray(orders) ? orders : []).filter(order => {
    const day = orderDay(order)
    if (!day) return !from && !to
    return (!from || day >= from) && (!to || day <= to)
  })
}

export function reportSummary(orders) {
  const list = Array.isArray(orders) ? orders : []
  const billable = list.filter(order => order.status !== 'cancelled')
  const booked = round2(billable.reduce((sum, order) => sum + amount(order), 0))
  const paid = round2(billable.filter(order => order.paymentStatus === 'paid').reduce((sum, order) => sum + amount(order), 0))

  const counts = {}
  list.forEach(order => {
    const status = STATUS_ORDER.includes(order.status) ? order.status : 'pending'
    counts[status] = (counts[status] || 0) + 1
  })
  const byStatus = STATUS_ORDER.filter(status => counts[status]).map(status => ({
    status,
    count: counts[status],
    percent: Math.round((counts[status] / list.length) * 100)
  }))

  const packages = {}
  billable.forEach(order => {
    const name = order.packageName || 'Package removed'
    packages[name] = packages[name] || { name, count: 0, revenue: 0 }
    packages[name].count += 1
    packages[name].revenue = round2(packages[name].revenue + amount(order))
  })
  const topPackages = Object.values(packages).sort((a, b) => b.revenue - a.revenue).slice(0, 5)

  return {
    count: list.length,
    booked,
    paid,
    average: billable.length ? round2(booked / billable.length) : 0,
    completed: list.filter(order => order.status === 'completed').length,
    byStatus,
    topPackages
  }
}

export const orderRef = order => order?.orderNumber || `#${String(order?._id || '').slice(-6).toUpperCase()}`

// Quote every cell, double inner quotes, and prefix cells a spreadsheet would treat as a formula.
const cell = value => {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function ordersToCsv(orders) {
  const header = ['Order', 'Event date', 'Customer', 'Package', 'Guests', 'Amount (RM)', 'Status', 'Payment']
  const rows = (Array.isArray(orders) ? orders : []).map(order => [
    orderRef(order),
    formatDate(order.eventDate || order.createdAt),
    order.customerName || '',
    order.packageName || '',
    order.numberOfPax ?? '',
    amount(order).toFixed(2),
    providerOrderStatus(order.status).label,
    paymentStatus(order.paymentStatus).label
  ])
  return [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
