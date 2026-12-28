import { describe, it, expect } from 'vitest'
import { barHeights, compactRM, monthLabel, RANGES, ratingText, timeAgo } from '../adminActivity.js'
import { formatDate } from '../format.js'

describe('admin activity helpers', () => {
  it('scales bars to the busiest month', () => {
    expect(barHeights([{ paidValue: 50 }, { paidValue: 200 }])).toEqual([25, 100])
  })

  it('draws empty months as zero, never NaN', () => {
    expect(barHeights([{ paidValue: 0 }, { paidValue: 0 }])).toEqual([0, 0])
    expect(barHeights([])).toEqual([])
    expect(barHeights([{}, { paidValue: 10 }])).toEqual([0, 100])
  })

  it('labels months by short name', () => {
    expect(monthLabel('2026-01')).toBe('Jan')
    expect(monthLabel('2026-12')).toBe('Dec')
  })

  it('offers three ranges', () => {
    expect(RANGES).toEqual([
      { value: '30d', label: 'Last 30 days' },
      { value: '90d', label: 'Last 90 days' },
      { value: '12m', label: 'Last 12 months' }
    ])
  })

  it('says how long ago something happened', () => {
    const now = new Date('2026-12-28T12:00:00')
    expect(timeAgo('2026-12-28T11:59:40', now)).toBe('Just now')
    expect(timeAgo('2026-12-28T11:35:00', now)).toBe('25 min ago')
    expect(timeAgo('2026-12-28T07:00:00', now)).toBe('5 h ago')
    expect(timeAgo('2026-12-20T09:00:00', now)).toBe(formatDate('2026-12-20T09:00:00'))
    expect(timeAgo('not a date', now)).toBe('')
  })

  it('shortens money for chart labels', () => {
    expect(compactRM(0)).toBe('RM 0')
    expect(compactRM(950)).toBe('RM 950')
    expect(compactRM(27988)).toBe('RM 28.0k')
    expect(compactRM(1250000)).toBe('RM 1.3m')
    expect(compactRM(undefined)).toBe('RM 0')
  })

  it('shows a rating or a placeholder', () => {
    expect(ratingText(4.7)).toBe('4.7')
    expect(ratingText(4)).toBe('4.0')
    expect(ratingText(null)).toBe('No ratings yet')
  })
})
