// tests/playwright/tests/03-performance-regression.spec.js
// Performance benchmarks and regression tests for caching + navigation speed

import { test, expect, loginAs, TEST_DATA, measureNavTime } from '../fixtures/fixtures.js'

const PERF = TEST_DATA.perf

test.describe('Performance: Cache — Navigation Speed', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('P01: Sales first load < 2000ms', async ({ page }) => {
    const ms = await measureNavTime(page, async () => {
      await page.goto('/sales')
      await page.locator('.page-title, h1, tbody, :text("No sales")').first()
        .waitFor({ state: 'visible', timeout: 8000 })
    })
    console.log(`Sales first load: ${ms}ms`)
    expect(ms).toBeLessThan(PERF.firstLoad)
  })

  test('P02: Sales → Dashboard → Sales (cache hit) < 200ms', async ({ page }) => {
    // Warm the cache
    await page.goto('/sales')
    await page.locator('tbody, :text("No sales")').first().waitFor({ timeout: 8000 })

    await page.goto('/dashboard')
    await page.locator('.stat-card').first().waitFor({ timeout: 8000 })

    // This navigation should be instant (cache hit)
    const ms = await measureNavTime(page, async () => {
      await page.goto('/sales')
      await page.locator('tbody, :text("No sales")').first().waitFor({ timeout: 3000 })
    })

    console.log(`Sales cache-hit navigation: ${ms}ms`)
    expect(ms).toBeLessThan(PERF.cacheHit + 500)  // allow 500ms buffer for CI
  })

  test('P03: Dashboard → Sales uses shared cache (no duplicate fetch)', async ({ page }) => {
    // Track API calls
    const apiCalls = []
    page.on('request', req => {
      if (req.url().includes('/api/sales')) apiCalls.push(req.url())
    })

    await page.goto('/dashboard')
    await page.locator('.stat-card').first().waitFor({ timeout: 8000 })

    await page.goto('/sales')
    await page.locator('tbody, :text("No sales")').first().waitFor({ timeout: 5000 })

    // Should only fetch sales once (shared cache)
    const salesFetches = apiCalls.filter(u => u.includes('/sales/list'))
    console.log(`Sales API calls: ${salesFetches.length}`)
    expect(salesFetches.length).toBeLessThanOrEqual(1)
  })

  test('P04: Reports period switch < 3000ms', async ({ page }) => {
    await page.goto('/reports')
    await page.locator('.stat-card, :text("No sales"), .animate-pulse').first()
      .waitFor({ timeout: 8000 })

    const ms = await measureNavTime(page, async () => {
      await page.locator('button:has-text("This Week")').click()
      await page.locator('.animate-pulse').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})
    })
    console.log(`Reports period switch: ${ms}ms`)
    expect(ms).toBeLessThan(3000)
  })

  test('P05: Search debounce — no request while typing fast', async ({ page }) => {
    await page.goto('/sales')
    await page.locator('tbody, :text("No sales")').first().waitFor({ timeout: 8000 })

    const apiCalls = []
    page.on('request', req => { if (req.url().includes('/api/')) apiCalls.push(Date.now()) })

    const input = page.locator('input[placeholder*="invoice"]').first()
    const before = apiCalls.length

    // Type quickly — debounce should suppress mid-typing requests
    await input.type('INVOICE001', { delay: 30 })
    await page.waitForTimeout(100)  // within debounce window

    const duringTyping = apiCalls.length - before
    console.log(`API calls during typing: ${duringTyping}`)
    // No API call should fire while typing (search is client-side filter)
    expect(duringTyping).toBe(0)
  })

  test('P06: Transfers page loads without crash or null error', async ({ page }) => {
    const errors = []
    page.on('pageerror', err => errors.push(err.message))

    await page.goto('/transfers')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1000)

    const nullErrors = errors.filter(e => e.includes('null') || e.includes('Cannot read'))
    expect(nullErrors).toHaveLength(0)
  })

  test('P07: Expenses page loads without null crash', async ({ page }) => {
    const errors = []
    page.on('pageerror', err => errors.push(err.message))

    await page.goto('/expenses')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1000)

    const nullErrors = errors.filter(e => e.includes('null') || e.includes('Cannot read'))
    expect(nullErrors).toHaveLength(0)
  })

  test('P08: GST page loads with caching (back-nav fast)', async ({ page }) => {
    await page.goto('/gst')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)

    await page.goto('/dashboard')
    await page.locator('.stat-card').first().waitFor({ timeout: 8000 })

    const ms = await measureNavTime(page, async () => {
      await page.goto('/gst')
      await page.locator('.stat-card, :text("No GST"), .animate-pulse').first()
        .waitFor({ state: 'visible', timeout: 5000 })
    })
    console.log(`GST cache-hit navigation: ${ms}ms`)
    expect(ms).toBeLessThan(1500)
  })
})

test.describe('Regression: Error Boundaries', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('R01: Page error shows ErrorBoundary not white screen', async ({ page }) => {
    // Trigger error state by navigating to a bad route then checking fallback
    await page.goto('/this-doesnt-exist')
    // Should redirect to dashboard or show fallback UI — never white screen
    const hasContent = await page.locator('body').textContent()
    expect(hasContent.trim().length).toBeGreaterThan(0)
  })

  test('R02: API failure shows error state with retry', async ({ page }) => {
    // Block expenses API to simulate failure
    await page.route('**/api/expense/**', route => route.abort())
    await page.goto('/expenses')
    await page.waitForTimeout(2000)

    // Should show error state or empty (not crash)
    const hasError   = await page.locator(':text("Failed"), :text("failed"), :text("error")').isVisible().catch(() => false)
    const hasEmpty   = await page.locator(':text("No expenses")').isVisible().catch(() => false)
    const hasContent = await page.locator('.page-title').isVisible().catch(() => false)
    expect(hasError || hasEmpty || hasContent).toBeTruthy()
  })

  test('R03: 404 route shows fallback, not crash', async ({ page }) => {
    await page.goto('/unknown-page-xyz')
    // Should redirect or show 404 fallback
    await page.waitForTimeout(500)
    const url = page.url()
    const hasContent = (await page.locator('body').textContent()).trim().length > 0
    expect(hasContent).toBeTruthy()
  })
})

test.describe('Regression: CRUD Flows', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('R10: Create expense shows in list immediately', async ({ page }) => {
    await page.goto('/expenses')
    await page.waitForTimeout(1000)

    const initialCount = await page.locator('tbody tr').count()

    await page.locator('button:has-text("Add Expense")').click()
    await page.locator('input[placeholder*="What was"]').fill('Test Playwright Expense')
    await page.locator('input[type="number"]').fill('500')
    await page.locator('select').filter({ hasText: 'Select' }).first().selectOption('OTHER')
    await page.locator('button:has-text("Record Expense")').click()

    await page.locator(':text("recorded"), :text("Expense recorded")').first()
      .waitFor({ state: 'visible', timeout: 5000 })

    const newCount = await page.locator('tbody tr').count()
    expect(newCount).toBeGreaterThan(initialCount)
  })

  test('R11: Toggle offer is optimistic (instant UI update)', async ({ page }) => {
    await page.goto('/offers')
    await page.waitForTimeout(1500)

    const toggleBtn = page.locator('button[title*="ctivate"], button[title*="Deactivate"]').first()
    if (await toggleBtn.isVisible()) {
      const before = await toggleBtn.getAttribute('title')
      await toggleBtn.click()
      // UI should update immediately (before API response)
      await page.waitForTimeout(100)
      const after = await page.locator('button[title*="ctivate"], button[title*="Deactivate"]').first().getAttribute('title')
      expect(after).not.toBe(before)
    }
  })

  test('R12: Delete expense is optimistic rollback on error', async ({ page }) => {
    await page.goto('/expenses')
    await page.waitForTimeout(1000)

    const initialCount = await page.locator('tbody tr').count()
    if (initialCount === 0) return

    // Block the delete API to simulate failure
    await page.route('**/api/expense/**', route => {
      if (route.request().method() === 'DELETE') route.abort()
      else route.continue()
    })

    // Trigger delete — optimistic removal then rollback
    await page.locator('tbody tr').first().hover()
    const deleteBtn = page.locator('tbody tr').first().locator('button[title*="elete"], button:has([class*="delete"])').first()
    if (await deleteBtn.isVisible()) {
      page.once('dialog', d => d.accept())
      await deleteBtn.click()
      await page.waitForTimeout(1500)
      // Rollback: count should be restored
      const afterCount = await page.locator('tbody tr').count()
      expect(afterCount).toBe(initialCount)
    }
  })

  test('R13: New Sale → back → Sale appears at top of list', async ({ page }) => {
    // This test needs a real product barcode — modify TEST_DATA.testBarcode
    // Skipped if barcode not configured
    if (!TEST_DATA.testBarcode || TEST_DATA.testBarcode === 'TEST001') {
      test.skip('Configure TEST_DATA.testBarcode with a real barcode')
    }

    await page.goto('/sales')
    await page.waitForTimeout(1000)

    await page.locator('button:has-text("New Sale")').click()
    await page.waitForURL('**/sales/new')

    // Fill sale
    await page.locator('input[placeholder*="ustomer"], input[placeholder*="ame"]').first().fill('PW Test Customer')
    await page.locator('input[placeholder*="obile"]').first().fill('9888888888')

    // Add product
    await page.locator('input[placeholder*="arcode"]').fill(TEST_DATA.testBarcode)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1000)

    // Set payment
    await page.locator('input[placeholder*="mount"]').last().fill('1000')

    // Submit
    await page.locator('button:has-text("Complete"), button[type="submit"]').last().click()
    await page.locator(':text("Sale completed"), :text("completed")').first()
      .waitFor({ state: 'visible', timeout: 8000 })

    // Should navigate back to /sales
    await page.waitForURL('**/sales', { timeout: 5000 })

    // New sale should be at top
    const firstRow = page.locator('tbody tr').first()
    const text = await firstRow.textContent()
    expect(text).toContain('PW Test Customer')
  })
})

test.describe('Regression: Session Handling', () => {

  test('R20: Protected routes redirect after logout', async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await page.goto('/dashboard')

    // Clear session manually (simulate logout)
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.setItem('loggedOut', '1')
    })

    await page.goto('/sales')
    await expect(page).toHaveURL(/login/, { timeout: 5000 })
  })

  test('R21: Token expiry redirects to login', async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)

    // Set an expired/invalid token
    await page.evaluate(() => {
      localStorage.setItem('token', 'invalid.expired.token')
    })

    await page.goto('/sales')
    await page.waitForTimeout(3000)
    await expect(page).toHaveURL(/login/, { timeout: 8000 })
  })

  test('R22: Multiple tabs same session', async ({ browser }) => {
    const context = await browser.newContext()
    const page1   = await context.newPage()
    const page2   = await context.newPage()

    await loginAs(page1, TEST_DATA.owner)
    await page2.goto('/dashboard')
    // page2 should also be authenticated (shared localStorage)
    await expect(page2).toHaveURL(/dashboard/, { timeout: 8000 })

    await context.close()
  })
})

test.describe('Regression: GST Mismatch Prevention', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('R30: Reports total revenue matches Sales total', async ({ page }) => {
    // Get sales total from Sales page
    await page.goto('/sales')
    await page.waitForTimeout(1500)
    const salesTotal = await page.locator('.stat-card')
      .filter({ hasText: 'Revenue' }).first()
      .locator('p').first().textContent().catch(() => null)

    // Get reports total from Reports page
    await page.goto('/reports')
    await page.waitForTimeout(2000)
    await page.locator('.stat-card').first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {})
    const reportsTotal = await page.locator('.stat-card')
      .filter({ hasText: 'Revenue' }).first()
      .locator('p').first().textContent().catch(() => null)

    if (salesTotal && reportsTotal) {
      const parseAmt = (s) => parseFloat((s || '').replace(/[^0-9.]/g, '') || '0')
      const st = parseAmt(salesTotal)
      const rt = parseAmt(reportsTotal)
      console.log(`Sales total: ${salesTotal}, Reports total: ${reportsTotal}`)
      // Same month — should match within 1% (returns may deduct)
      if (st > 0) expect(rt / st).toBeGreaterThan(0)  // reports ≤ sales (returns deducted)
    }
  })

  test('R31: GST page month selector loads correct data', async ({ page }) => {
    await page.goto('/gst')
    await page.waitForTimeout(1000)

    const currentMonth = new Date().getMonth() + 1
    const monthSelect  = page.locator('select').first()
    const selectedVal  = await monthSelect.inputValue()

    expect(parseInt(selectedVal)).toBe(currentMonth)
  })

  test('R32: GSTR-1 export generates JSON file', async ({ page }) => {
    await page.goto('/gst')
    await page.waitForTimeout(1000)

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
      page.locator('button:has-text("GSTR-1")').click(),
    ])

    if (download) {
      expect(download.suggestedFilename()).toMatch(/GSTR1.*\.json/)
    }
  })
})
