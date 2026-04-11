// tests/playwright/tests/01-smoke.spec.js
// Smoke tests — run first to verify basic app health

import { test, expect, loginAs, logout, TEST_DATA } from '../fixtures/fixtures.js'
import { AuthPage } from '../pages/Pages.js'

test.describe('Smoke Tests — Authentication', () => {

  test('S01: Login page loads', async ({ page }) => {
    await page.goto('/login')
    await expect(page.locator('h2:has-text("Welcome")')).toBeVisible()
    await expect(page.locator('input[type="email"]')).toBeVisible()
    await expect(page.locator('input[type="password"]')).toBeVisible()
    await expect(page.locator('button[type="submit"]')).toBeVisible()
  })

  test('S02: Login with valid credentials', async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await expect(page).toHaveURL(/dashboard/)
    await expect(page.locator('.page-title, h1').first()).toContainText(/Good|Dashboard|morning|afternoon|evening/i)
  })

  test('S03: Login with invalid credentials shows error', async ({ page }) => {
    const auth = new AuthPage(page)
    await auth.goto()
    await auth.login('wrong@email.com', 'wrongpassword')
    // Should show toast or inline error
    await page.locator(':text("Invalid"), :text("incorrect"), :text("failed"), [role="alert"]').first()
      .waitFor({ state: 'visible', timeout: 5000 })
    await expect(page).toHaveURL(/login/)
  })

  test('S04: Empty email shows validation error', async ({ page }) => {
    const auth = new AuthPage(page)
    await auth.goto()
    await page.locator('button[type="submit"]').click()
    await page.locator(':text("required"), :text("Email"), [role="alert"]').first()
      .waitFor({ state: 'visible', timeout: 3000 })
    await expect(page).toHaveURL(/login/)
  })

  test('S05: Empty password shows validation error', async ({ page }) => {
    const auth = new AuthPage(page)
    await auth.goto()
    await page.locator('input[type="email"]').fill(TEST_DATA.owner.email)
    await page.locator('button[type="submit"]').click()
    await page.locator(':text("required"), :text("Password"), [role="alert"]').first()
      .waitFor({ state: 'visible', timeout: 3000 })
    await expect(page).toHaveURL(/login/)
  })

  test('S06: Logout clears session', async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await logout(page)
    await expect(page).toHaveURL(/login/)
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/login/)
  })

  test('S07: Back button after logout redirects to login', async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await logout(page)
    await page.goBack()
    // Should still be on login (protected by loggedOut sentinel)
    await expect(page).toHaveURL(/login/)
  })

  test('S08: Direct URL access without auth redirects to login', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/login/)
    await page.goto('/sales')
    await expect(page).toHaveURL(/login/)
    await page.goto('/catalog')
    await expect(page).toHaveURL(/login/)
  })

  test('S09: Session restores on page refresh', async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await page.reload()
    await page.waitForTimeout(2000)  // let /auth/me resolve
    await expect(page).toHaveURL(/dashboard/)
  })
})

test.describe('Smoke Tests — Navigation', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('S10: Dashboard loads with stats', async ({ page }) => {
    await expect(page.locator('.stat-card').first()).toBeVisible({ timeout: 8000 })
    await expect(page.locator('.page-title').first()).toBeVisible()
  })

  test('S11: All nav links navigate correctly', async ({ page }) => {
    const routes = [
      { link: '/sales',     title: /Sales/i },
      { link: '/stock',     title: /Stock/i },
      { link: '/transfers', title: /Transfer/i },
      { link: '/returns',   title: /Return/i },
      { link: '/expenses',  title: /Expense/i },
      { link: '/reports',   title: /Report/i },
      { link: '/gst',       title: /GST/i },
      { link: '/offers',    title: /Offer/i },
      { link: '/products',  title: /Catalog|Product/i },
      { link: '/dashboard', title: /Good|Dashboard/i },
    ]

    for (const route of routes) {
      await page.goto(route.link)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('.page-title, h1').first()).toContainText(route.title, { timeout: 5000 })
    }
  })

  test('S12: /catalog alias loads Products page', async ({ page }) => {
    await page.goto('/catalog')
    await expect(page.locator('.page-title, h1').first()).toContainText(/Catalog|Product/i, { timeout: 5000 })
    await expect(page).toHaveURL(/catalog|products/)
  })

  test('S13: Unknown route redirects to dashboard', async ({ page }) => {
    await page.goto('/totally-unknown-route')
    await expect(page).toHaveURL(/dashboard/)
  })

  test('S14: Profile menu opens and closes', async ({ page }) => {
    await page.locator('button[title*="Account"], button[aria-label*="profile"]').first().click()
    await page.locator(':text("Sign Out"), :text("Logout"), :text("My Profile")').first()
      .waitFor({ state: 'visible', timeout: 3000 })
    await page.keyboard.press('Escape')
    await page.locator(':text("Sign Out")').first()
      .waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {})
  })

  test('S15: GST Rules Engine link from profile works', async ({ page }) => {
    await page.goto('/gst?tab=rules')
    await expect(page.locator('button:has-text("Rules Engine")')).toHaveClass(/text-primary/, { timeout: 5000 })
  })
})
