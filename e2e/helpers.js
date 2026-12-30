// Shared steps for the browser tests. Accounts and data are set up through the API with the same
// helpers as the API tests, so every test account ends in @test.local and is removed afterwards.
import { expect } from '@playwright/test'

export { ACCOUNTS, call, login, createProvider, createCustomer, cleanupTestData } from '../backend/tests/helpers.mjs'

// The password the API test helpers give the accounts they create
export const TEST_PASSWORD = 'secret123'

// Signs in through the login page, in its own browser context so several people can be signed in at once
export async function signIn(browser, email, password = TEST_PASSWORD) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/login')
  await page.getByPlaceholder('you@example.com').fill(email)
  await page.getByPlaceholder('Your password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
  return page
}

// A date far enough ahead for any caterer's notice period, as the date input wants it
export function futureDate(days = 75) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  return date.toISOString().slice(0, 10)
}

// Collects uncaught errors and console errors on a page, so a test can say there were none
export function watchErrors(page) {
  const errors = []
  page.on('pageerror', error => errors.push(`page error: ${error.message}`))
  page.on('console', message => {
    if (message.type() !== 'error') return
    const where = message.location()?.url
    errors.push(`console: ${message.text()}${where ? ` (${where})` : ''}`)
  })
  // The address behind a "Failed to load resource" message
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.request().method()} ${response.url()}`)
  })
  return errors
}
