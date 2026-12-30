import { describe, it, expect } from 'vitest'
import { bookingQuery, filterCaterers, sortCaterers } from '../caterers.js'

const caterers = [
  { _id: 'a', businessName: 'Dapur Mak Long', area: 'Shah Alam, Selangor', minPricePerPax: 15, paxRange: { min: 30, max: 1000 }, rating: 4.7, reviewCount: 6, createdAt: '2026-01-01' },
  { _id: 'b', businessName: 'Green Leaf', area: 'Kuala Lumpur, Wilayah Persekutuan', minPricePerPax: 25, paxRange: { min: 20, max: 500 }, rating: 4.7, reviewCount: 9, createdAt: '2026-06-01' },
  { _id: 'c', businessName: 'New Kitchen', area: 'Ipoh, Perak', minPricePerPax: null, paxRange: { min: null, max: null }, rating: null, reviewCount: 0, createdAt: '2026-12-01' }
]
const ids = list => list.map(c => c._id)

describe('filterCaterers', () => {
  it('ignores empty filters', () => {
    expect(ids(filterCaterers(caterers, {}))).toEqual(['a', 'b', 'c'])
    expect(ids(filterCaterers(caterers, { location: '', guests: '', maxPrice: '', minRating: '' }))).toEqual(['a', 'b', 'c'])
  })

  it('matches location in area or name, ignoring case', () => {
    expect(ids(filterCaterers(caterers, { location: 'selangor' }))).toEqual(['a'])
    expect(ids(filterCaterers(caterers, { location: 'green' }))).toEqual(['b'])
  })

  it('keeps caterers whose pax range fits the guest count (open bounds allowed)', () => {
    expect(ids(filterCaterers(caterers, { guests: 800 }))).toEqual(['a', 'c'])
    expect(ids(filterCaterers(caterers, { guests: 25 }))).toEqual(['b', 'c'])
  })

  it('filters by max price and min rating, excluding unknowns', () => {
    expect(ids(filterCaterers(caterers, { maxPrice: 20 }))).toEqual(['a'])
    expect(ids(filterCaterers(caterers, { minRating: 4.5 }))).toEqual(['a', 'b'])
  })
})

describe('sortCaterers', () => {
  it('sorts by rating, then review count, unrated last', () => {
    expect(ids(sortCaterers(caterers, 'rating'))).toEqual(['b', 'a', 'c'])
  })

  it('sorts by lowest price, unknown price last', () => {
    expect(ids(sortCaterers(caterers, 'price'))).toEqual(['a', 'b', 'c'])
  })

  it('sorts by newest', () => {
    expect(ids(sortCaterers(caterers, 'newest'))).toEqual(['c', 'b', 'a'])
  })

  it('does not mutate the input', () => {
    const copy = [...caterers]
    sortCaterers(caterers, 'newest')
    expect(caterers).toEqual(copy)
  })
})

describe('searching by date', () => {
  it('drops caterers who are not free that day, and keeps those not checked', () => {
    const list = [{ _id: 'a', availableOnDate: true }, { _id: 'b', availableOnDate: false }, { _id: 'c' }]
    expect(ids(filterCaterers(list, {}))).toEqual(['a', 'c'])
  })
})

describe('bookingQuery', () => {
  const today = '2027-03-01'
  it('keeps the search the customer made, to fill in the quote form', () => {
    expect(bookingQuery({ date: '2027-03-10', guests: '80', location: ' Shah Alam ', sort: 'price' }, today))
      .toEqual({ date: '2027-03-10', guests: '80', location: 'Shah Alam' })
  })

  it('leaves out past dates, empty values and nonsense', () => {
    expect(bookingQuery({ date: '2027-02-01', guests: 'lots', location: '' }, today)).toEqual({})
    expect(bookingQuery({ date: ['2027-03-10'], guests: '0' }, today)).toEqual({})
    expect(bookingQuery(undefined, today)).toEqual({})
  })
})
