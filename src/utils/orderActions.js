import { formatDate } from './format.js'

// Customer-side order rules, matching backend/utils/orderRules.js.

// 'cancel' while pending, 'request' once confirmed (the caterer decides), 'requested' while
// a request waits, null when the order is finished
export function customerCancelOption(order) {
  if (order?.status === 'pending') return 'cancel'
  if (order?.status === 'confirmed' || order?.status === 'preparing') {
    return order.cancellationRequest ? 'requested' : 'request'
  }
  return null
}

export const PAY_WITHIN_HOURS = 48
const HOUR = 60 * 60 * 1000
// Shown in Malaysia time (UTC+8) wherever the browser is
const MY_OFFSET = 8 * HOUR
const pad = n => String(n).padStart(2, '0')

function malaysiaParts(time) {
  const shifted = new Date(time + MY_OFFSET)
  return {
    day: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
    clock: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`
  }
}

// An accepted quote is paid within 48 hours, or by the start of the event day if sooner
export function payDeadline(quotation, now = new Date()) {
  if (quotation?.status !== 'accepted' || !quotation.acceptedAt) return null
  const due = new Date(quotation.acceptedAt).getTime() + PAY_WITHIN_HOURS * HOUR
  const eventDay = new Date(quotation.eventDate)
  const eventStarts = Date.UTC(eventDay.getUTCFullYear(), eventDay.getUTCMonth(), eventDay.getUTCDate()) - MY_OFFSET
  const deadline = Math.min(due, eventStarts)
  const { day, clock } = malaysiaParts(deadline)
  return deadline < new Date(now).getTime()
    ? { overdue: true, text: `The time to pay ran out on ${formatDate(day)}` }
    : { overdue: false, text: `Pay by ${formatDate(day)}, ${clock}` }
}

// Card payments save the order first, so a charge can never happen without an order behind it,
// then charge the card and have the server confirm it with Stripe. Once the card is charged a
// failed check isn't a failed payment: the success page and Stripe's webhook check again.
export async function payByCard({ createOrder, confirmCard, verify }) {
  const order = await createOrder()
  const result = await confirmCard()
  if (result?.error) throw new Error(result.error.message)
  try {
    await verify(order._id || order.id)
  } catch {
    // Checked again on the success page
  }
  return order
}

// A transfer slip is for a bank transfer the caterer hasn't confirmed yet (matches the server)
export function canSendSlip(order) {
  return order?.paymentMethod === 'manual_transfer' && order.status !== 'cancelled'
    && ['pending', 'pending_verification'].includes(order.paymentStatus)
}

export const SLIP_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const SLIP_MAX_BYTES = 5 * 1024 * 1024

// Checked before uploading, so a wrong file is caught without a round trip
export function slipFileProblem(file) {
  if (!SLIP_TYPES.includes(file?.type)) return 'Choose a photo (JPG, PNG or WebP) or a PDF of your transfer.'
  if (file.size > SLIP_MAX_BYTES) return 'The slip must be 5 MB or smaller.'
  return ''
}
