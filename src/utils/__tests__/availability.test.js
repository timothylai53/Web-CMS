import { describe, it, expect } from 'vitest'
import { dateIssue, closedDays, dayKeyOf } from '../availability.js'

const calendar = {
  earliestDate: '2027-03-04',
  unavailable: [
    { date: '2027-03-06', reason: 'full' },
    { date: '2027-03-10', reason: 'blocked' },
    { date: '2027-03-11', reason: 'blocked' }
  ]
}

describe('dateIssue', () => {
  it('a free date has no issue', () => {
    expect(dateIssue('2027-03-05', calendar, 'Mak Long')).toBe('')
  })

  it('explains why a date cannot be booked', () => {
    expect(dateIssue('2027-03-03', calendar, 'Mak Long')).toBe('Mak Long needs more notice. The earliest date you can book is 4 Mar 2027.')
    expect(dateIssue('2027-03-06', calendar, 'Mak Long')).toBe('Mak Long is fully booked on 6 Mar 2027. Please choose another date.')
    expect(dateIssue('2027-03-10', calendar, 'Mak Long')).toBe("Mak Long isn't taking bookings on 10 Mar 2027. Please choose another date.")
  })

  it('says nothing until a date is picked or while the calendar is loading', () => {
    expect(dateIssue('', calendar, 'Mak Long')).toBe('')
    expect(dateIssue('2027-03-06', null, 'Mak Long')).toBe('')
  })
})

describe('closedDays', () => {
  it('lists the next days that cannot be booked, with a short label', () => {
    expect(closedDays(calendar, 2)).toEqual([
      { date: '2027-03-06', label: '6 Mar 2027', reason: 'Fully booked' },
      { date: '2027-03-10', label: '10 Mar 2027', reason: 'Closed' }
    ])
    expect(closedDays(null)).toEqual([])
  })
})

describe('dayKeyOf', () => {
  it('names a calendar day the way the server does, in local time', () => {
    expect(dayKeyOf(new Date(2027, 2, 5, 23, 30))).toBe('2027-03-05')
    expect(dayKeyOf(new Date(2027, 11, 31, 0, 5))).toBe('2027-12-31')
  })
})
