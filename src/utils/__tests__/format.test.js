import { describe, it, expect } from 'vitest'
import { formatRM, formatDate, initials, timeAgo } from '../format.js'

describe('formatRM', () => {
  it('formats ringgit with thousands separators and 2 decimals', () => {
    expect(formatRM(1234)).toBe('RM 1,234.00')
    expect(formatRM(0)).toBe('RM 0.00')
    expect(formatRM(18.5)).toBe('RM 18.50')
  })

  it('shows a dash for missing values instead of RM 0.00 or NaN', () => {
    expect(formatRM(null)).toBe('—')
    expect(formatRM(undefined)).toBe('—')
    expect(formatRM(NaN)).toBe('—')
    expect(formatRM('abc')).toBe('—')
  })
})

describe('formatDate', () => {
  it('formats as day month year', () => {
    expect(formatDate('2027-09-20')).toBe('20 Sep 2027')
    expect(formatDate(new Date(2027, 0, 5))).toBe('5 Jan 2027')
  })

  it('shows a dash for invalid dates', () => {
    expect(formatDate('not a date')).toBe('—')
    expect(formatDate(null)).toBe('—')
  })
})

describe('initials', () => {
  it('takes the first letters of the first two words', () => {
    expect(initials('Dapur Mak Long')).toBe('DM')
    expect(initials('rasa')).toBe('R')
    expect(initials('  green   leaf ')).toBe('GL')
  })

  it('falls back to ? for empty names', () => {
    expect(initials('')).toBe('?')
    expect(initials(undefined)).toBe('?')
  })
})

describe('timeAgo', () => {
  const now = new Date(2027, 2, 10, 12, 0)
  const minutesAgo = m => new Date(now.getTime() - m * 60 * 1000)

  it('says how long ago something happened', () => {
    expect(timeAgo(minutesAgo(0.5), now)).toBe('Just now')
    expect(timeAgo(minutesAgo(5), now)).toBe('5 min ago')
    expect(timeAgo(minutesAgo(180), now)).toBe('3 h ago')
    expect(timeAgo(minutesAgo(26 * 60), now)).toBe('Yesterday')
    expect(timeAgo(minutesAgo(4 * 24 * 60), now)).toBe('4 days ago')
  })

  it('shows the date for anything older than a week', () => {
    expect(timeAgo(new Date(2027, 1, 20), now)).toBe('20 Feb 2027')
  })
})
