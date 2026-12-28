import { describe, it, expect } from 'vitest'
import { lockScroll, unlockScroll } from '../scrollLock.js'

const fakeBody = () => ({ style: { overflow: '' } })

describe('scroll lock', () => {
  it('locks and unlocks the page', () => {
    const body = fakeBody()
    lockScroll(body)
    expect(body.style.overflow).toBe('hidden')
    unlockScroll(body)
    expect(body.style.overflow).toBe('')
  })

  it('stays locked until every dialog that locked it has closed', () => {
    const body = fakeBody()
    lockScroll(body)
    lockScroll(body)
    unlockScroll(body)
    expect(body.style.overflow).toBe('hidden')
    unlockScroll(body)
    expect(body.style.overflow).toBe('')
  })

  it('ignores an extra unlock', () => {
    const body = fakeBody()
    unlockScroll(body)
    lockScroll(body)
    expect(body.style.overflow).toBe('hidden')
    unlockScroll(body)
    expect(body.style.overflow).toBe('')
  })
})
