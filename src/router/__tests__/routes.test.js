import { describe, it, expect } from 'vitest'
import { routes } from '../routes.js'

const records = list => list.flatMap(record => [record, ...records(record.children || [])])
const label = record => record.name || record.path

describe('routes', () => {
  it('loads each page only when it is opened, except the home page and its layout', () => {
    const eager = records(routes)
      .filter(record => record.component && typeof record.component !== 'function')
      .map(label)
    expect(eager).toEqual(['/', 'Landing'])
  })

  it('still has every portal page', () => {
    const names = records(routes).map(record => record.name).filter(Boolean)
    expect(names).toEqual(expect.arrayContaining([
      'Login', 'CatererList', 'PackagePage', 'Payment', 'Account',
      'CateringProviderDashboard', 'CateringProviderQuotations', 'CateringProviderReports', 'ProviderNotifications',
      'AdminDashboard', 'AdminApplications', 'AdminSignIns'
    ]))
  })

  it('asks visitors to sign in before opening a caterer or a package', () => {
    const byName = Object.fromEntries(records(routes).filter(record => record.name).map(record => [record.name, record]))
    for (const name of ['CatererProfile', 'PackagePage']) {
      expect(byName[name].meta.requiresAuth, name).toBe(true)
      expect(byName[name].meta.role, `${name} is open to any signed-in account`).toBeUndefined()
    }
    for (const name of ['Landing', 'CatererList']) {
      expect(byName[name].meta.requiresAuth, `${name} stays public`).toBe(false)
    }
  })
})
