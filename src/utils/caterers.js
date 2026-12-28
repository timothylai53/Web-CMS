const isSet = value => value !== null && value !== undefined && value !== ''

export function filterCaterers(list, { location, guests, maxPrice, minRating } = {}) {
  const term = isSet(location) ? String(location).trim().toLowerCase() : ''
  const pax = isSet(guests) ? Number(guests) : null
  const priceCap = isSet(maxPrice) ? Number(maxPrice) : null
  const ratingFloor = isSet(minRating) ? Number(minRating) : null

  return (list || []).filter(caterer => {
    if (term) {
      const haystack = `${caterer.area || ''} ${caterer.businessName || ''}`.toLowerCase()
      if (!haystack.includes(term)) return false
    }
    if (pax !== null && Number.isFinite(pax)) {
      const { min = null, max = null } = caterer.paxRange || {}
      if (min !== null && pax < min) return false
      if (max !== null && pax > max) return false
    }
    if (priceCap !== null && Number.isFinite(priceCap)) {
      if (caterer.minPricePerPax === null || caterer.minPricePerPax === undefined) return false
      if (caterer.minPricePerPax > priceCap) return false
    }
    if (ratingFloor !== null && Number.isFinite(ratingFloor)) {
      if (caterer.rating === null || caterer.rating === undefined) return false
      if (caterer.rating < ratingFloor) return false
    }
    return true
  })
}

// Nulls always sort last, whichever direction the main key goes.
const nullsLast = (a, b, compare) => {
  const aMissing = a === null || a === undefined
  const bMissing = b === null || b === undefined
  if (aMissing && bMissing) return 0
  if (aMissing) return 1
  if (bMissing) return -1
  return compare(a, b)
}

export function sortCaterers(list, sort) {
  const copy = [...(list || [])]
  if (sort === 'rating') {
    return copy.sort((a, b) =>
      nullsLast(a.rating, b.rating, (x, y) => y - x) || (b.reviewCount || 0) - (a.reviewCount || 0))
  }
  if (sort === 'price') {
    return copy.sort((a, b) => nullsLast(a.minPricePerPax, b.minPricePerPax, (x, y) => x - y))
  }
  if (sort === 'newest') {
    return copy.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  }
  return copy
}
