// Reads the text of a quote request (dishes picked, waiter and venue answers, the customer's
// remarks) into named groups, for the customer's and the caterer's quotation pages.

const CATEGORY_NAMES = {
  rice: 'Rice',
  'main dish': 'Main dish',
  'main dishes': 'Main dish',
  'side dish': 'Side dish',
  sides: 'Side dish',
  drinks: 'Beverage',
  drink: 'Beverage',
  beverage: 'Beverage',
  beverages: 'Beverage',
  dessert: 'Dessert',
  desserts: 'Dessert',
  'waiter service': 'Waiter service',
  venue: 'Venue',
  'customer remarks': 'Customer remarks',
  note: 'Note',
  notes: 'Note',
  general: 'General'
}
const NUMBERED = new Set(['rice', 'main dish', 'side dish', 'beverage', 'dessert'])
const SINGLE_LINE = new Set(['waiter service', 'venue'])
const IGNORED_HEADERS = ['QUOTATION REQUEST', 'SELECTED ITEMS', 'BASED ON PACKAGE', 'STANDARD PRICE']
const NUMBERED_ITEMS = /\d+[)\-]\s+[^\d].*?(?=(?:\s\d+[)\-]\s+)|$)|\d+\.(?!\d)\s+.*?(?=(?:\s\d+\.(?!\d)\s+)|$)/g

const titleCase = text => String(text || '').split(' ').filter(Boolean).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')

export function normalizeRequirementCategory(name) {
  const key = String(name || '').toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim()
  if (!key) return 'General'
  return CATEGORY_NAMES[key] || titleCase(key)
}

const categoryKey = name => normalizeRequirementCategory(name).toLowerCase()
export const isNumberedCategory = name => NUMBERED.has(categoryKey(name))
export const isSingleLineCategory = name => SINGLE_LINE.has(categoryKey(name))

export const singleLineText = group =>
  group?.items?.length ? group.items.join(' ').replace(/\s+/g, ' ').trim() : '-'

// "Heading: text" or "Heading:" on its own. A colon between two digits is a time (12:30), not a heading.
const splitHeading = line => {
  for (let i = line.indexOf(':'); i !== -1; i = line.indexOf(':', i + 1)) {
    if (/\d/.test(line[i - 1] || '') && /\d/.test(line[i + 1] || '')) continue
    const heading = line.slice(0, i).trim()
    if (heading.length < 2 || heading.length > 40 || heading.includes(':')) return null
    return { heading, body: line.slice(i + 1).trim() }
  }
  return null
}

const isBoilerplate = line => {
  const cleaned = String(line || '').trim()
  if (!cleaned || /^[━\-_=]{3,}$/.test(cleaned)) return true
  const upper = cleaned.toUpperCase()
  return IGNORED_HEADERS.some(header => upper.includes(header))
}

// [{ name, items }] in the order the groups first appear; empty groups are left out
export function categorizeRequirements(text) {
  const rawText = String(text || '').trim()
  if (!rawText) return []

  const groups = {}
  const ensure = name => (groups[name] = groups[name] || [])
  const add = (name, item) => {
    const category = normalizeRequirementCategory(name)
    const list = ensure(category)
    const cleaned = String(item || '').trim()
    if (!cleaned) return
    if (isSingleLineCategory(category) && list.length) {
      list[0] = `${list[0]} ${cleaned}`.replace(/\s+/g, ' ').trim()
      return
    }
    list.push(cleaned)
  }

  let current = 'General'
  rawText.split(/\r?\n|;/).map(line => line.trim()).filter(Boolean).forEach(line => {
    if (line.toUpperCase().startsWith('CUSTOMER REMARKS')) {
      current = 'Customer remarks'
      ensure(current)
      return
    }
    if (isBoilerplate(line)) return

    const split = splitHeading(line)
    if (split && !split.body) {
      current = normalizeRequirementCategory(split.heading)
      ensure(current)
      return
    }

    if (split) {
      const category = normalizeRequirementCategory(split.heading)
      const { body } = split
      current = category
      const numbered = body.match(NUMBERED_ITEMS)
      const items = numbered?.length
        ? numbered.map(item => item.replace(/^\d+\s*[).-]\s*/, '').trim())
        : body.split(',').map(part => part.trim())
      items.filter(Boolean).forEach(item => add(category, item))
      return
    }

    add(current, line.replace(/^[-•]\s*/, '').replace(/^\d+\s*[.)-]\s*/, ''))
  })

  return Object.entries(groups).map(([name, items]) => ({ name, items })).filter(group => group.items.length > 0)
}

// How each group is shown: add-ons on one line, dishes numbered, everything else as a list
export function requirementBlocks(groups) {
  return groups.map(group => {
    if (isSingleLineCategory(group.name)) return { name: group.name, mode: 'line', text: singleLineText(group), items: [] }
    return { name: group.name, mode: isNumberedCategory(group.name) ? 'numbered' : 'list', items: group.items }
  })
}
