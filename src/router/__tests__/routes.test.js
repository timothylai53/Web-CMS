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
})
