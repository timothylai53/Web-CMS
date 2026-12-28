import { describe, it, expect } from 'vitest'
import { detailsFromUser, passwordErrors, profileErrors, profileChanged } from '../accountForm.js'

describe('account form', () => {
  it('starts from the signed-in user, with blanks for missing fields', () => {
    expect(detailsFromUser({ fullName: 'Jane', phone: null, email: 'j@x.com' })).toEqual({ fullName: 'Jane', phone: '', address: '' })
    expect(detailsFromUser(null)).toEqual({ fullName: '', phone: '', address: '' })
  })

  it('accepts complete details', () => {
    expect(profileErrors({ fullName: 'Jane Customer', phone: '+60 12-345 6789', address: 'Ipoh' })).toEqual({})
    expect(profileErrors({ fullName: 'Jane', phone: '', address: '' })).toEqual({})
  })

  it('needs a name, a valid phone and a short enough address', () => {
    expect(profileErrors({ fullName: '  ', phone: 'call me', address: 'x'.repeat(301) })).toEqual({
      fullName: 'Enter your full name',
      phone: 'Enter a valid phone number',
      address: 'Address must be 300 characters or fewer'
    })
  })

  it('knows when nothing has changed', () => {
    const saved = { fullName: 'Jane', phone: '012', address: 'Ipoh' }
    expect(profileChanged(saved, { fullName: ' Jane ', phone: '012', address: 'Ipoh' })).toBe(false)
    expect(profileChanged(saved, { ...saved, address: 'KL' })).toBe(true)
  })

  it('checks the new password before sending it', () => {
    expect(passwordErrors({ current: '', next: '', confirm: '' })).toEqual({
      current: 'Enter your current password',
      next: 'Use at least 6 characters'
    })
    expect(passwordErrors({ current: 'old123', next: 'new1234', confirm: 'new12345' })).toEqual({
      confirm: "Passwords don't match"
    })
    expect(passwordErrors({ current: 'old123', next: 'old123', confirm: 'old123' })).toEqual({
      next: 'Choose a password different from your current one'
    })
    expect(passwordErrors({ current: 'old123', next: 'new1234', confirm: 'new1234' })).toEqual({})
  })
})
