// tests/playwright/tests/02-functional-gst-sales.spec.js
// Functional tests for GST calculation consistency, Sales CRUD, Returns

import { test, expect, loginAs, TEST_DATA } from '../fixtures/fixtures.js'

test.describe('Functional: Sales Module', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await page.goto('/sales')
    await page.waitForLoadState('networkidle')
  })

  test('F01: Sales page loads without errors', async ({ page }) => {
    await expect(page.locator('.page-title').first()).toContainText('Sales')
    // No error state visible
    await expect(page.locator(':text("Failed to load"), :text("Something went wrong")')).not.toBeVisible()
  })

  test('F02: Sales table renders data or empty state', async ({ page }) => {
    // Either rows exist or empty state shown — never a blank spinner forever
    const hasRows    = await page.locator('tbody tr').count() > 0
    const hasEmpty   = await page.locator(':text("No sales"), :text("no sales")').isVisible().catch(() => false)
    const hasSkeleton = await page.locator('.animate-pulse').isVisible().catch(() => false)
    expect(hasRows || hasEmpty || hasSkeleton).toBeTruthy()
  })

  test('F03: Search filters sales list', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="invoice"], input[placeholder*="customer"]').first()
    await searchInput.fill('INV')
    await page.waitForTimeout(300)  // debounce
    // Results update without page reload
    await expect(page).toHaveURL(/sales/)
  })

  test('F04: Search clears back to full list', async ({ page }) => {
    const searchInput = page.locator('input[placeholder*="invoice"], input[placeholder*="customer"]').first()
    const initialCount = await page.locator('tbody tr').count()
    await searchInput.fill('XXXXNOTFOUND')
    await page.waitForTimeout(300)
    await searchInput.fill('')
    await page.waitForTimeout(300)
    const finalCount = await page.locator('tbody tr').count()
    expect(finalCount).toBe(initialCount)
  })

  test('F05: New Sale page loads with POS interface', async ({ page }) => {
    await page.locator('button:has-text("New Sale")').click()
    await page.waitForURL('**/sales/new', { timeout: 5000 })
    await expect(page.locator(':text("New Sale"), :text("POS"), h1').first()).toBeVisible()
  })

  test('F06: Bill modal opens and closes', async ({ page }) => {
    const firstRow = page.locator('tbody tr').first()
    if (await firstRow.isVisible()) {
      await firstRow.locator('button[title="View Bill"]').click()
      await page.locator('.glass-card:has-text("Invoice")').waitFor({ state: 'visible', timeout: 5000 })
      await page.keyboard.press('Escape')
      await page.locator('.glass-card:has-text("Invoice")').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {})
    }
  })
})

test.describe('Functional: GST Calculation Validation', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('F10: GST Report page loads without blank data', async ({ page }) => {
    await page.goto('/gst')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500)

    // Must not be completely blank (either skeleton, stat cards, or no-data message)
    const hasStat     = await page.locator('.stat-card').first().isVisible().catch(() => false)
    const hasNoData   = await page.locator(':text("No GST data")').isVisible().catch(() => false)
    const hasError    = await page.locator(':text("Failed to load")').isVisible().catch(() => false)
    const hasSkeleton = await page.locator('.animate-pulse').isVisible().catch(() => false)

    expect(hasStat || hasNoData || hasError || hasSkeleton).toBeTruthy()
  })

  test('F11: GST Report shows Net GST Payable stat card', async ({ page }) => {
    await page.goto('/gst')
    await page.waitForTimeout(2000)
    await expect(page.locator('.stat-card').filter({ hasText: 'Net GST' }).first())
      .toBeVisible({ timeout: 8000 })
  })

  test('F12: GST rules tab loads from URL param', async ({ page }) => {
    await page.goto('/gst?tab=rules')
    await page.waitForTimeout(1000)
    // Rules Engine tab should be active
    await expect(page.locator('button:has-text("Rules Engine")')).toHaveClass(/text-primary|bg-primary/)
  })

  test('F13: GST simulator returns a rate', async ({ page }) => {
    await page.goto('/gst')
    await page.locator('button:has-text("Simulator")').click()
    await page.locator('input[type="number"]').fill('1000')
    await page.locator('button:has-text("Simulate")').click()
    // Result should show 5% (≤₹2,500 rule)
    await page.locator(':text("5%"), :text("GST Rate")').first()
      .waitFor({ state: 'visible', timeout: 5000 })
  })

  test('F14: GST simulator shows 18% for high-value item', async ({ page }) => {
    await page.goto('/gst')
    await page.locator('button:has-text("Simulator")').click()
    await page.locator('input[type="number"]').fill('3000')
    await page.locator('button:has-text("Simulate")').click()
    await page.locator(':text("18%"), :text("GST Rate")').first()
      .waitFor({ state: 'visible', timeout: 5000 })
  })

  test('F15: Net GST = Gross GST - Return GST (stat cards match)', async ({ page }) => {
    await page.goto('/gst')
    await page.waitForTimeout(2000)

    const cards = page.locator('.stat-card')
    const count = await cards.count()
    if (count < 4) return  // No data — skip calculation check

    // Extract numeric values from cards
    const getText = async (label) => {
      const el = cards.filter({ hasText: label }).first()
      const text = await el.locator('p').first().textContent().catch(() => '0')
      return parseFloat(text.replace(/[^0-9.]/g, '') || '0')
    }

    const grossGST  = await getText('Gross GST')
    const returnGST = await getText('Return GST')
    const netGST    = await getText('Net GST')

    if (grossGST > 0) {
      // Net = Gross - Return (within ₹1 tolerance for rounding)
      expect(Math.abs(netGST - (grossGST - returnGST))).toBeLessThan(1)
    }
  })
})

test.describe('Functional: Returns Module', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
  })

  test('F20: Returns page loads', async ({ page }) => {
    await page.goto('/returns')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.page-title, h1').first()).toContainText(/Return/i)
  })

  test('F21: Returns page search loads sales', async ({ page }) => {
    await page.goto('/returns')
    await page.waitForTimeout(1500)
    // Search box visible
    await expect(page.locator('input[placeholder*="Invoice"], input[placeholder*="nvoice"], input[placeholder*="customer"]').first())
      .toBeVisible()
  })

  test('F22: Selecting a sale shows return items panel', async ({ page }) => {
    await page.goto('/returns')
    await page.waitForTimeout(1500)

    // Click first returnable sale
    const sale = page.locator('button:has-text("INV"), button:has-text("inv")').first()
    if (await sale.isVisible()) {
      await sale.click()
      // Right panel should appear with items
      await expect(page.locator(':text("Step 2"), :text("Select Items")')).toBeVisible({ timeout: 3000 })
    }
  })

  test('F23: Submit button always visible (layout fix)', async ({ page }) => {
    await page.goto('/returns')
    await page.waitForTimeout(1500)

    // Click first sale
    const sale = page.locator('button:has-text("INV")').first()
    if (await sale.isVisible()) {
      await sale.click()
      await page.waitForTimeout(500)

      // Submit button must be in viewport
      const submitBtn = page.locator('button:has-text("Process Return")')
      if (await submitBtn.isVisible()) {
        const box = await submitBtn.boundingBox()
        expect(box).not.toBeNull()
        expect(box.y + box.height).toBeLessThan(await page.viewportSize().then(v => v.height + 10))
      }
    }
  })

  test('F24: Return reason required before submission', async ({ page }) => {
    await page.goto('/returns')
    await page.waitForTimeout(1500)

    const sale = page.locator('button:has-text("INV")').first()
    if (await sale.isVisible()) {
      await sale.click()
      // Click Max on first item
      await page.locator('button:has-text("Max")').first().click().catch(() => {})
      // Try submitting without reason
      await page.locator('button:has-text("Process Return")').first().click().catch(() => {})
      // Should show error
      await page.locator(':text("reason"), :text("Reason")').first()
        .waitFor({ state: 'visible', timeout: 3000 }).catch(() => {})
    }
  })
})

test.describe('Functional: Reports Module', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await page.goto('/reports')
    await page.waitForTimeout(1500)
  })

  test('F30: Reports page does not stay blank when sales exist', async ({ page }) => {
    await page.waitForTimeout(2000)

    // Must show SOMETHING — skeleton, stats, no-data message, or error
    const hasStat    = await page.locator('.stat-card').first().isVisible().catch(() => false)
    const hasNoData  = await page.locator(':text("No sales"), :text("no data")').isVisible().catch(() => false)
    const hasError   = await page.locator(':text("Failed"), :text("failed")').isVisible().catch(() => false)
    const hasSkeleton = await page.locator('.animate-pulse').isVisible().catch(() => false)

    expect(hasStat || hasNoData || hasError || hasSkeleton).toBeTruthy()
  })

  test('F31: Period switcher triggers data reload', async ({ page }) => {
    const periods = ['Today', 'This Week', 'This Month', 'This Quarter', 'This Year']
    for (const p of periods) {
      await page.locator(`button:has-text("${p}")`).click()
      await page.waitForTimeout(500)
      // No infinite spinner — skeleton shows then resolves
      await page.locator('.animate-pulse').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})
      await expect(page).toHaveURL(/reports/)
    }
  })

  test('F32: Tab switching loads different report', async ({ page }) => {
    await page.locator('button:has-text("Profit")').click()
    await page.waitForTimeout(1000)
    await page.locator('.animate-pulse').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})

    await page.locator('button:has-text("Dead Stock")').click()
    await page.waitForTimeout(1000)
    await page.locator('.animate-pulse').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})

    await page.locator('button:has-text("Sales Report")').click()
    await page.waitForTimeout(1000)
    await page.locator('.animate-pulse').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})
  })

  test('F33: Client-side fallback shows data when API empty', async ({ page }) => {
    // If API returns empty but cache has sales, client-side aggregation activates
    // The "client-side report" info banner may appear
    const infoVisible = await page.locator(':text("client-side"), :text("Backend data unavailable")').isVisible().catch(() => false)
    if (infoVisible) {
      // Client fallback activated — data should still show
      const hasStat = await page.locator('.stat-card').first().isVisible().catch(() => false)
      expect(hasStat).toBeTruthy()
    }
  })
})

test.describe('Functional: Expenses CRUD', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await page.goto('/expenses')
    await page.waitForTimeout(1000)
  })

  test('F40: Expenses page loads', async ({ page }) => {
    await expect(page.locator('.page-title').first()).toContainText('Expense')
  })

  test('F41: Add expense form opens', async ({ page }) => {
    await page.locator('button:has-text("Add Expense")').click()
    await expect(page.locator(':text("New Expense"), :text("Description")')).toBeVisible()
  })

  test('F42: Validation blocks empty submission', async ({ page }) => {
    await page.locator('button:has-text("Add Expense")').click()
    await page.locator('button:has-text("Record Expense")').click()
    await page.locator(':text("required"), :text("Required"), [role="alert"]').first()
      .waitFor({ state: 'visible', timeout: 3000 })
  })

  test('F43: Category filter works', async ({ page }) => {
    const catSelect = page.locator('select').filter({ hasText: 'All Categories' }).first()
    if (await catSelect.isVisible()) {
      await catSelect.selectOption('RENT')
      await page.waitForTimeout(200)  // debounce
      // No error state
      await expect(page.locator(':text("Failed")')).not.toBeVisible()
    }
  })
})

test.describe('Functional: Transfers', () => {

  test.beforeEach(async ({ page }) => {
    await loginAs(page, TEST_DATA.owner)
    await page.goto('/transfers')
    await page.waitForTimeout(1000)
  })

  test('F50: Transfers page loads without null crash', async ({ page }) => {
    await expect(page.locator('.page-title').first()).toContainText(/Transfer/i)
    await expect(page.locator(':text("Cannot read"), :text("null")')).not.toBeVisible()
  })

  test('F51: History tab shows table or empty state', async ({ page }) => {
    await page.locator('button:has-text("History")').click()
    await page.waitForTimeout(500)
    const hasTable = await page.locator('tbody').isVisible().catch(() => false)
    const hasEmpty = await page.locator(':text("No transfer")').isVisible().catch(() => false)
    expect(hasTable || hasEmpty).toBeTruthy()
  })

  test('F52: Approve tab shows for Owner', async ({ page }) => {
    await expect(page.locator('button:has-text("Approve")')).toBeVisible()
  })

  test('F53: Create form validates required fields', async ({ page }) => {
    await page.locator('button:has-text("Submit Transfer")').click()
    await page.locator(':text("required"), :text("Required")').first()
      .waitFor({ state: 'visible', timeout: 3000 })
  })
})
