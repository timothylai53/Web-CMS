import { describe, it, expect } from 'vitest'
import { toRichLines } from '../richText.js'

describe('toRichLines', () => {
  it('splits text into lines of plain and bold parts', () => {
    expect(toRichLines('Try **Kenduri Klasik** at RM 18\nfor 100 guests')).toEqual([
      [{ text: 'Try ', bold: false }, { text: 'Kenduri Klasik', bold: true }, { text: ' at RM 18', bold: false }],
      [{ text: 'for 100 guests', bold: false }]
    ])
  })

  it('keeps markup-looking text as plain text', () => {
    expect(toRichLines('<img src=x onerror=alert(1)>')).toEqual([[{ text: '<img src=x onerror=alert(1)>', bold: false }]])
  })

  it('handles empty input and unclosed markers', () => {
    expect(toRichLines('')).toEqual([])
    expect(toRichLines(null)).toEqual([])
    expect(toRichLines('a **b')).toEqual([[{ text: 'a **b', bold: false }]])
  })
})
