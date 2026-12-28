import { describe, it, expect } from 'vitest'
import { csvFilename, filterSignIns, filterUsers, roleLabel, ROLE_TABS, SIGN_IN_TABS, usersCsv } from '../adminPeople.js'

const users = [
  { _id: '1', role: 'customer', fullName: 'Aisyah Rahman', email: 'aisyah@example.com', username: 'aisyah' },
  { _id: '2', role: 'cateringProvider', fullName: 'Mak Long', email: 'maklong@demo.local', businessName: 'Dapur Mak Long' },
  { _id: '3', role: 'customer', fullName: null, email: 'nobody@example.com' }
]

describe('admin people helpers', () => {
  it('offers role and sign-in tabs', () => {
    expect(ROLE_TABS.map(tab => tab.value)).toEqual(['all', 'customer', 'cateringProvider'])
    expect(SIGN_IN_TABS.map(tab => tab.value)).toEqual(['all', 'failed', 'success'])
  })

  it('labels roles in plain words', () => {
    expect(roleLabel('customer')).toBe('Customer')
    expect(roleLabel('cateringProvider')).toBe('Caterer')
    expect(roleLabel('superadmin')).toBe('Admin')
    expect(roleLabel(null)).toBe('—')
  })

  it('filters users by role', () => {
    expect(filterUsers(users, { role: 'customer' }).map(user => user._id)).toEqual(['1', '3'])
    expect(filterUsers(users, { role: 'all' })).toHaveLength(3)
  })

  it('searches name, username, email and business name, ignoring case', () => {
    expect(filterUsers(users, { search: 'DAPUR' }).map(user => user._id)).toEqual(['2'])
    expect(filterUsers(users, { search: 'aisyah' }).map(user => user._id)).toEqual(['1'])
    expect(filterUsers(users, { search: 'nobody@' }).map(user => user._id)).toEqual(['3'])
    expect(filterUsers(users, { role: 'customer', search: 'mak' })).toEqual([])
  })

  it('filters sign-ins by result and email', () => {
    const logs = [
      { _id: 'a', email: 'One@x.com', success: true },
      { _id: 'b', email: 'two@x.com', success: false },
      { _id: 'c', email: '', success: false }
    ]
    expect(filterSignIns(logs, { result: 'failed' }).map(log => log._id)).toEqual(['b', 'c'])
    expect(filterSignIns(logs, { result: 'success' }).map(log => log._id)).toEqual(['a'])
    expect(filterSignIns(logs, { result: 'all', search: 'one' }).map(log => log._id)).toEqual(['a'])
  })

  it('exports the same CSV columns as before, quoted, with formulas neutralised', () => {
    const csv = usersCsv([
      { fullName: 'A "B"', username: 'ab', email: 'a@b.c', phone: '+6012', role: 'customer', isActive: true, createdAt: '2026-12-01' },
      { fullName: '=HYPERLINK(1)', email: 'x@y.z', role: 'cateringProvider', businessName: 'Biz', approvalStatus: 'approved', isActive: false }
    ])
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe('fullName,username,email,phone,role,businessName,approvalStatus,isActive,createdAt')
    expect(lines[1]).toBe('"A ""B""","ab","a@b.c","\'+6012","customer","","","true","2026-12-01"')
    expect(lines[2]).toBe('"\'=HYPERLINK(1)","","x@y.z","","cateringProvider","Biz","approved","false",""')
  })

  it('names the export after the date', () => {
    expect(csvFilename(new Date('2026-12-28T10:00:00Z'))).toBe('users-2026-12-28.csv')
  })
})
