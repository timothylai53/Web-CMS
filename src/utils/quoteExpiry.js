import { formatDate } from './format.js'

// A priced quote can be accepted until its validUntil (7 days after it was sent, set by the server).
// Quotes priced before expiry existed have no validUntil and never expire.
export function quoteExpiry(quotation, now = new Date()) {
  const waiting = ['quoted', 'quotedEdited'].includes(quotation?.status)
  if (!waiting || !quotation.validUntil) return { expired: false, text: '' }
  const validUntil = new Date(quotation.validUntil)
  return validUntil < now
    ? { expired: true, text: `Expired on ${formatDate(validUntil)}` }
    : { expired: false, text: `Valid until ${formatDate(validUntil)}` }
}
