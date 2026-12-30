// The main journey, clicked through by a customer and a caterer in two browsers:
// request a quote → the caterer prices it → accept → pay by bank transfer → the caterer confirms
// the money arrived → the customer downloads the receipt.
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import { ACCOUNTS, call, login, createProvider, createCustomer, cleanupTestData, signIn, futureDate } from './helpers.js'

test.describe.configure({ mode: 'serial' })

let caterer, customer, pkg
let customerPage, catererPage

test.beforeAll(async ({ browser }) => {
  const admin = await login(...ACCOUNTS.admin)
  caterer = await createProvider(admin, { businessName: 'E2E Dapur Ujian' })
  customer = await createCustomer({ fullName: 'Nadia Ujian' })
  const created = await call('POST', '/menu/packages', caterer.token, {
    name: 'E2E Nasi Lemak Set', description: 'Nasi lemak with sambal, egg and ayam goreng', price: 25, minPax: 20, maxPax: 300
  })
  expect(created.status, created.data?.message).toBe(201)
  pkg = created.data.package
  customerPage = await signIn(browser, customer.email)
  catererPage = await signIn(browser, caterer.email)
})

test.afterAll(async () => {
  await customerPage?.context().close()
  await catererPage?.context().close()
  await cleanupTestData()
})

test('the customer requests a quote from the package page', async () => {
  const page = customerPage
  await page.goto(`/packages/${pkg._id}`)
  await expect(page.getByRole('heading', { name: 'E2E Nasi Lemak Set' })).toBeVisible()

  await page.locator('#q-date').fill(futureDate())
  await page.locator('#q-time').fill('12:00')
  await page.getByLabel('Event location').fill('Dewan Komuniti Seksyen 7, Shah Alam')
  await page.locator('#q-guests').fill('50')
  await page.getByLabel('Remarks (optional)').fill('No peanuts please. Set up by 11:30.')
  // 50 guests × RM 25
  await expect(page.locator('.estimate__row--total')).toContainText('RM 1,250.00')

  await page.getByRole('button', { name: 'Request quote' }).click()
  await expect(page).toHaveURL(/\/quotations/)
  await expect(page.getByText('E2E Nasi Lemak Set').first()).toBeVisible()
})

test('the caterer sees the request with the same price and sends a quote', async () => {
  const page = catererPage
  await page.goto('/provider/quotations')
  await page.getByRole('button', { name: 'Price this request' }).first().click()

  await expect(page.getByRole('heading', { name: 'Price this request' })).toBeVisible()
  await expect(page.getByText('Nadia Ujian').first()).toBeVisible()
  // The suggested price matches the estimate the customer saw
  await expect(page.locator('#main, main').getByText('RM 1,250.00').first()).toBeVisible()
  // The customer's remark, with its time kept whole
  await expect(page.getByText('No peanuts please. Set up by 11:30.')).toBeVisible()

  await page.getByRole('button', { name: 'Send quote' }).click()
  await expect(page.getByRole('heading', { name: 'Price this request' })).toBeHidden({ timeout: 20_000 })
})

test('the customer opens the quote PDF and accepts the quote', async () => {
  const page = customerPage
  await page.goto('/quotations')
  await page.getByRole('button', { name: 'View details' }).first().click()
  const pdfLink = page.getByRole('link', { name: 'Open PDF' })
  await expect(pdfLink).toBeVisible()
  // The PDF opens from the signed link the page was given, and not from its bare address
  const href = await pdfLink.getAttribute('href')
  expect(href).toMatch(/\/uploads\/quotations\/.+\?expires=\d+&sig=/)
  const pdf = await page.request.get(href)
  expect(pdf.status()).toBe(200)
  expect(pdf.headers()['content-type']).toContain('application/pdf')
  expect((await pdf.body()).toString('latin1')).toContain('(RM 1,250.00)')
  expect((await page.request.get(href.split('?')[0])).status()).toBe(403)

  const details = page.getByRole('dialog')
  await details.getByRole('button', { name: 'Accept quote' }).click()
  const confirm = page.getByRole('dialog').filter({ hasText: /accept/i }).last()
  await confirm.getByRole('button', { name: /accept/i }).click()
  // Accepting goes straight on to paying
  await expect(page).toHaveURL(/\/payment/)
})

test('the customer pays by bank transfer', async () => {
  const page = customerPage
  await expect(page.getByText('E2E Dapur Ujian')).toBeVisible()
  await page.getByText('Bank transfer', { exact: true }).click()
  // RM 1,250 + 5% service fee + RM 50 delivery
  const pay = page.getByRole('button', { name: 'Pay RM 1,362.50' })
  await expect(pay).toBeEnabled()
  await pay.click()
  await expect(page).toHaveURL(/\/payment\/success\//, { timeout: 20_000 })
})

test('the caterer confirms the transfer arrived', async () => {
  const page = catererPage
  await page.goto('/provider/orders')
  await page.getByRole('button', { name: 'Verify payment' }).first().click()
  await page.getByRole('button', { name: 'Mark as paid' }).click()
  await expect(page.getByText(/marked as received/i)).toBeVisible()
})

test('the customer downloads a receipt that adds up', async () => {
  const page = customerPage
  await page.goto('/orders')
  const receiptButton = page.getByRole('button', { name: 'Receipt' }).first()
  await expect(receiptButton).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), receiptButton.click()])
  expect(download.suggestedFilename()).toMatch(/^CaterFlow-receipt-ORD-\d{8}-\d+\.pdf$/)
  const text = fs.readFileSync(await download.path(), 'latin1')
  for (const piece of ['(PAID)', '(E2E Dapur Ujian)', '(Nadia Ujian)', '(RM 1,250.00)', '(RM 62.50)', '(RM 50.00)', '(RM 1,362.50)']) {
    expect(text).toContain(piece)
  }
})
