import { describe, it, expect } from 'vitest'
import { quoteExpiry } from '../quoteExpiry.js'

const now = new Date(2027, 2, 5, 12, 0)

describe('quoteExpiry', () => {
  it('a priced quote shows until when it can be accepted', () => {
    const q = { status: 'quoted', validUntil: new Date(2027, 2, 8, 9, 0).toISOString() }
    expect(quoteExpiry(q, now)).toEqual({ expired: false, text: 'Valid until 8 Mar 2027' })
  })

  it('a priced quote past that time has expired', () => {
    const q = { status: 'quotedEdited', validUntil: new Date(2027, 2, 4, 9, 0).toISOString() }
    expect(quoteExpiry(q, now)).toEqual({ expired: true, text: 'Expired on 4 Mar 2027' })
  })

  it('quotes that are not waiting for the customer, or have no expiry, never expire', () => {
    const past = new Date(2027, 0, 1).toISOString()
    for (const q of [{ status: 'accepted', validUntil: past }, { status: 'pending' }, { status: 'quoted', validUntil: null }]) {
      expect(quoteExpiry(q, now)).toEqual({ expired: false, text: '' })
    }
  })
})
