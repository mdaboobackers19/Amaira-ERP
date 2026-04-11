// tests/playwright/fixtures/fixtures.js
// Shared fixtures used across all test files

import { test as base, expect } from '@playwright/test'
import { AuthPage, AppNav, SalesPage, NewSalePage, GSTPageObj, ReportsPage } from '../pages/Pages.js'

// ── Test data ──────────────────────────────────────────────
export const TEST_DATA = {
  owner: {
    email:    'owner@amaira.com',
    password: 'password123',
    role:     'OWNER',
  },
  cashier: {
    email:    'cashier@amaira.com',
    password: 'password123',
    role:     'CASHIER',
  },
  inventory: {
    email:    'inventory@amaira.com',
    password: 'password123',
    role:     'INVENTORY',
  },
  // Adjust to a real barcode in your DB
  testBarcode:    'TEST001',
  testCustomer:   { name: 'Test Customer', mobile: '9999999999' },
  invalidEmail:   'notanemail',
  invalidPassword:'x',
  // Performance thresholds
  perf: {
    firstLoad:    2000,  // ms — initial page load
    cacheHit:     200,   // ms — back-navigation (cache)
    searchDebounce: 300, // ms — search triggers after this
    apiTimeout:   5000,  // ms — API must respond within
  },
}

// ── Custom test fixture ────────────────────────────────────
export const test = base.extend({
  // Auto-login before each test
  authenticatedPage: async ({ page }, use) => {
    const auth = new AuthPage(page)
    await auth.goto()
    await auth.login(TEST_DATA.owner.email, TEST_DATA.owner.password)
    await auth.expectLoginSuccess()
    await use(page)
  },

  // Page objects
  authPage:     async ({ page }, use) => { await use(new AuthPage(page)) },
  nav:          async ({ page }, use) => { await use(new AppNav(page)) },
  salesPage:    async ({ page }, use) => { await use(new SalesPage(page)) },
  newSalePage:  async ({ page }, use) => { await use(new NewSalePage(page)) },
  gstPage:      async ({ page }, use) => { await use(new GSTPageObj(page)) },
  reportsPage:  async ({ page }, use) => { await use(new ReportsPage(page)) },
})

export { expect }

// ── Auth helper (use in beforeEach) ────────────────────────
export async function loginAs(page, user = TEST_DATA.owner) {
  const auth = new AuthPage(page)
  await auth.goto()
  await auth.login(user.email, user.password)
  await page.waitForURL('**/dashboard', { timeout: 10000 })
}

// ── Logout helper ──────────────────────────────────────────
export async function logout(page) {
  // Click profile avatar
  await page.locator('button:has-text("A"), [title*="Account"]').first().click()
  await page.locator('button:has-text("Sign Out"), button:has-text("Logout")').first().click()
  await page.waitForURL('**/login', { timeout: 5000 })
}

// ── Measure navigation time ────────────────────────────────
export async function measureNavTime(page, action) {
  const start = Date.now()
  await action()
  const ms = Date.now() - start
  return ms
}
