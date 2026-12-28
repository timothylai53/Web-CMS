import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useConfirmStore } from '../confirm.js'

describe('confirm store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('opens with the given text and resolves with the answer', async () => {
    const store = useConfirmStore()
    const result = store.ask({ title: 'Delete package?', message: 'm', confirmLabel: 'Delete', tone: 'danger' })
    expect(store.open).toBe(true)
    expect(store.title).toBe('Delete package?')
    expect(store.message).toBe('m')
    expect(store.confirmLabel).toBe('Delete')
    expect(store.tone).toBe('danger')
    store.answer(true)
    await expect(result).resolves.toBe(true)
    expect(store.open).toBe(false)
  })

  it('uses neutral defaults', () => {
    const store = useConfirmStore()
    store.ask({ title: 'Continue?' })
    expect(store.confirmLabel).toBe('Confirm')
    expect(store.cancelLabel).toBe('Cancel')
    expect(store.tone).toBe('primary')
  })

  it('lets the question name the way out', () => {
    const store = useConfirmStore()
    store.ask({ title: 'Cancel order?', confirmLabel: 'Cancel order', cancelLabel: 'Keep order' })
    expect(store.cancelLabel).toBe('Keep order')
    store.ask({ title: 'Next?' })
    expect(store.cancelLabel).toBe('Cancel')
  })

  it('answers no to an earlier question when a new one is asked', async () => {
    const store = useConfirmStore()
    const first = store.ask({ title: 'First?' })
    const second = store.ask({ title: 'Second?' })
    await expect(first).resolves.toBe(false)
    expect(store.title).toBe('Second?')
    store.answer(true)
    await expect(second).resolves.toBe(true)
  })
})
