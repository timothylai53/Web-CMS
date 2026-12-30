// Every main page opens for its role without a script error, a console error or an error message,
// using the seed's demo accounts (read-only: nothing is clicked that changes data).
import { test, expect } from '@playwright/test'
import { signIn, watchErrors } from './helpers.js'

const ROLES = [
  {
    name: 'customer',
    account: ['daniel@demo.caterflow.local', 'demo12345'],
    pages: ['/', '/caterers', '/quotations', '/orders', '/chat', '/account']
  },
  {
    name: 'caterer',
    account: ['maklong@demo.caterflow.local', 'demo12345'],
    pages: ['/provider/dashboard', '/provider/orders', '/provider/quotations', '/provider/menu', '/provider/events',
      '/provider/inventory', '/provider/logistics', '/provider/reports', '/provider/profile', '/provider/chat',
      '/provider/reviews', '/provider/notifications']
  },
  {
    name: 'admin',
    account: ['superadmin@catering.com', 'superadmin123'],
    pages: ['/superadmin/dashboard', '/superadmin/activity', '/superadmin/applications', '/superadmin/change-requests',
      '/superadmin/caterers', '/superadmin/users', '/superadmin/settings', '/superadmin/sign-ins']
  }
]

for (const role of ROLES) {
  test(`every ${role.name} page opens without errors`, async ({ browser }) => {
    const page = await signIn(browser, ...role.account)
    const errors = watchErrors(page)
    for (const path of role.pages) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await expect(page, `${path} stays open`).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}(\\?|$)`))
      await expect(page.getByText(/something went wrong|couldn't load|could not load/i), `${path} shows no error`).toHaveCount(0)
      expect(errors, `${path} has no script or console errors`).toEqual([])
    }
    await page.context().close()
  })
}
