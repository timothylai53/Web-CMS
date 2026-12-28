import { describe, it, expect } from 'vitest'
import { resolveAssetUrl } from '../assets.js'

const API = 'http://localhost:5000/api'

describe('resolveAssetUrl', () => {
  it('keeps absolute and data URLs', () => {
    expect(resolveAssetUrl('https://images.unsplash.com/x.jpg', API)).toBe('https://images.unsplash.com/x.jpg')
    expect(resolveAssetUrl('data:image/png;base64,AAA', API)).toBe('data:image/png;base64,AAA')
  })

  it('serves uploads through the API, like the old menu page', () => {
    expect(resolveAssetUrl('/uploads/packages/a.jpg', API)).toBe('http://localhost:5000/api/uploads/packages/a.jpg')
    expect(resolveAssetUrl('uploads/a.jpg', API + '/')).toBe('http://localhost:5000/api/uploads/a.jpg')
    expect(resolveAssetUrl('/images/b.png', API)).toBe('http://localhost:5000/images/b.png')
  })

  it('returns an empty string for missing paths', () => {
    expect(resolveAssetUrl('', API)).toBe('')
    expect(resolveAssetUrl(null, API)).toBe('')
  })
})
