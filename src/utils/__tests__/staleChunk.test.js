import { describe, it, expect } from 'vitest'
import { isStaleChunkError } from '../staleChunk.js'

describe('stale page files after a new release', () => {
  it('recognises a page file that failed to load, in each browser', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: http://x/assets/Orders-abc.js'))).toBe(true)
    expect(isStaleChunkError(new TypeError('error loading dynamically imported module'))).toBe(true)
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleChunkError(new Error('Unable to preload CSS for /assets/Orders-abc.css'))).toBe(true)
  })

  it('leaves every other error alone', () => {
    expect(isStaleChunkError(new Error('Request failed with status code 500'))).toBe(false)
    expect(isStaleChunkError(undefined)).toBe(false)
  })
})
