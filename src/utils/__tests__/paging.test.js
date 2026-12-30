import { describe, it, expect } from 'vitest'
import { firstPage, showMoreLabel } from '../paging.js'

describe('showing long lists a page at a time', () => {
  const list = Array.from({ length: 23 }, (_, i) => i)

  it('shows the first page, then more on request', () => {
    expect(firstPage(list, 10)).toHaveLength(10)
    expect(firstPage(list, 20)).toHaveLength(20)
    expect(firstPage(list, 30)).toHaveLength(23)
    expect(firstPage(null, 10)).toEqual([])
  })

  it('says how many more there are, or nothing once all are shown', () => {
    expect(showMoreLabel(23, 10, 10)).toBe('Show 10 more (13 left)')
    expect(showMoreLabel(23, 20, 10)).toBe('Show 3 more')
    expect(showMoreLabel(23, 30, 10)).toBe('')
  })
})
