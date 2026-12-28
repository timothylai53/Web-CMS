import { describe, it, expect } from 'vitest'
import { isSessionExpired } from '../session.js'

const failure = (status, url, auth = 'Bearer abc') => ({
  response: { status },
  config: { url, headers: auth ? { Authorization: auth } : {} }
})

describe('isSessionExpired', () => {
  it('is true when a signed-in request is rejected with 401', () => {
    expect(isSessionExpired(failure(401, '/chat/unread-count'))).toBe(true)
  })

  it('ignores wrong-password responses from the login form', () => {
    expect(isSessionExpired(failure(401, '/auth/login'))).toBe(false)
  })

  it('ignores requests sent without a token, other statuses and network errors', () => {
    expect(isSessionExpired(failure(401, '/orders', null))).toBe(false)
    expect(isSessionExpired(failure(403, '/orders'))).toBe(false)
    expect(isSessionExpired(failure(500, '/orders'))).toBe(false)
    expect(isSessionExpired({ message: 'Network Error' })).toBe(false)
    expect(isSessionExpired(undefined)).toBe(false)
  })
})
