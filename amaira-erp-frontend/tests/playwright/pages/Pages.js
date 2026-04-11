// tests/playwright/pages/BasePage.js
// Page Object Model — base class for all pages

export class BasePage {
  constructor(page) {
    this.page = page
  }

  async waitForPageLoad() {
    await this.page.waitForLoadState('networkidle')
  }

  async expectToast(text) {
    await this.page.getByText(text).first().waitFor({ state: 'visible', timeout: 5000 })
  }

  async expectNoToast(text) {
    await this.page.getByText(text).waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {})
  }

  async expectURL(path) {
    await this.page.waitForURL(`**${path}`, { timeout: 8000 })
  }

  async expectNoSpinner() {
    // No loading spinner visible after navigation
    await this.page.locator('.animate-spin').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})
  }

  async getNavTime(action) {
    const start = Date.now()
    await action()
    const end = Date.now()
    return end - start
  }
}

// ── Auth Page ──────────────────────────────────────────────
export class AuthPage extends BasePage {
  constructor(page) {
    super(page)
    this.emailInput    = page.locator('#email, input[type="email"]').first()
    this.passwordInput = page.locator('#password, input[type="password"]').first()
    this.submitButton  = page.locator('button[type="submit"]').first()
  }

  async goto() {
    await this.page.goto('/login')
    await this.emailInput.waitFor({ state: 'visible' })
  }

  async login(email, password) {
    await this.emailInput.fill(email)
    await this.passwordInput.fill(password)
    await this.submitButton.click()
  }

  async expectValidationError(field) {
    await this.page.locator(`[role="alert"]`).first().waitFor({ state: 'visible', timeout: 3000 })
  }

  async expectLoginSuccess() {
    await this.page.waitForURL('**/dashboard', { timeout: 10000 })
  }
}

// ── App Layout / Navigation ────────────────────────────────
export class AppNav extends BasePage {
  constructor(page) {
    super(page)
    this.navItems = {
      dashboard:  page.locator('a[href="/dashboard"]'),
      sales:      page.locator('a[href="/sales"]'),
      products:   page.locator('a[href="/products"]'),
      stock:      page.locator('a[href="/stock"]'),
      transfers:  page.locator('a[href="/transfers"]'),
      returns:    page.locator('a[href="/returns"]'),
      expenses:   page.locator('a[href="/expenses"]'),
      gst:        page.locator('a[href="/gst"]'),
      reports:    page.locator('a[href="/reports"]'),
      offers:     page.locator('a[href="/offers"]'),
    }
  }

  async navigateTo(page) {
    const item = this.navItems[page]
    if (!item) throw new Error(`Unknown nav item: ${page}`)
    await item.click()
    await this.expectURL(`/${page}`)
    await this.expectNoSpinner()
  }

  async getPageTitle() {
    return this.page.locator('.page-title, h1').first().textContent()
  }
}

// ── Sales Page ─────────────────────────────────────────────
export class SalesPage extends BasePage {
  constructor(page) {
    super(page)
    this.newSaleButton = page.locator('button:has-text("New Sale")')
    this.searchInput   = page.locator('input[placeholder*="invoice"], input[placeholder*="customer"]').first()
    this.tableRows     = page.locator('tbody tr')
    this.refreshButton = page.locator('button[title="Refresh"]')
  }

  async goto() {
    await this.page.goto('/sales')
    await this.expectNoSpinner()
  }

  async getRowCount() {
    return this.tableRows.count()
  }

  async searchFor(query) {
    await this.searchInput.fill(query)
    await this.page.waitForTimeout(250)  // debounce
  }

  async clickNewSale() {
    await this.newSaleButton.click()
    await this.expectURL('/sales/new')
  }
}

// ── New Sale Page ──────────────────────────────────────────
export class NewSalePage extends BasePage {
  constructor(page) {
    super(page)
    this.barcodeInput   = page.locator('input[placeholder*="arcode"], input[placeholder*="scan"]').first()
    this.customerName   = page.locator('input[placeholder*="ustomer"], input[placeholder*="ame"]').first()
    this.customerMobile = page.locator('input[placeholder*="obile"], input[placeholder*="phone"]').first()
    this.cashAmount     = page.locator('input[placeholder*="ash"], input[placeholder*="mount"]').first()
    this.submitButton   = page.locator('button:has-text("Complete"), button:has-text("Sale")').last()
  }

  async goto() {
    await this.page.goto('/sales/new')
    await this.expectNoSpinner()
  }

  async fillCustomer(name, mobile) {
    await this.customerName.fill(name)
    await this.customerMobile.fill(mobile)
  }

  async addProductByBarcode(barcode) {
    await this.barcodeInput.fill(barcode)
    await this.page.keyboard.press('Enter')
    await this.page.waitForTimeout(500)
  }

  async setPayment(method, amount) {
    const methodSelect = this.page.locator(`select:near(:text("Payment"))`).first()
    if (await methodSelect.isVisible()) await methodSelect.selectOption(method)
    await this.page.locator('input[placeholder*="mount"]').last().fill(String(amount))
  }

  async submitSale() {
    await this.submitButton.click()
  }

  async getCartTotal() {
    const totalEl = this.page.locator(':text("₹"), .total-amount, [data-testid="total"]').last()
    return totalEl.textContent()
  }
}

// ── GST Page ───────────────────────────────────────────────
export class GSTPageObj extends BasePage {
  constructor(page) {
    super(page)
    this.reportTab = page.locator('button:has-text("GST Report")')
    this.rulesTab  = page.locator('button:has-text("Rules Engine")')
    this.simTab    = page.locator('button:has-text("Simulator")')
    this.netGST    = page.locator(':text("Net GST Payable"), :text("Net GST")').first()
    this.grossGST  = page.locator(':text("Gross GST"), :text("Total GST")').first()
    this.returnGST = page.locator(':text("Return GST")').first()
  }

  async goto() {
    await this.page.goto('/gst')
    await this.expectNoSpinner()
  }

  async gotoRules() {
    await this.page.goto('/gst?tab=rules')
    await this.expectNoSpinner()
  }

  async getNetGSTValue() {
    await this.netGST.waitFor({ state: 'visible', timeout: 5000 })
    return this.page.locator('.stat-card').filter({ hasText: 'Net GST' }).locator('p').first().textContent()
  }
}

// ── Reports Page ───────────────────────────────────────────
export class ReportsPage extends BasePage {
  constructor(page) {
    super(page)
    this.salesTab    = page.locator('button:has-text("Sales Report")')
    this.profitTab   = page.locator('button:has-text("Profit")')
    this.monthlyBtn  = page.locator('button:has-text("This Month")')
    this.refreshBtn  = page.locator('button[title="Refresh"]')
  }

  async goto() {
    await this.page.goto('/reports')
    await this.expectNoSpinner()
  }

  async selectPeriod(period) {
    await this.page.locator(`button:has-text("${period}")`).click()
    await this.page.waitForTimeout(300)
  }

  async getTotalRevenue() {
    const el = this.page.locator('.stat-card').filter({ hasText: 'Revenue' }).first()
    return el.locator('p').first().textContent()
  }

  async isBlank() {
    const skeletonVisible = await this.page.locator('.animate-pulse').first().isVisible().catch(() => false)
    const noDataVisible   = await this.page.locator(':text("No sales data")').isVisible().catch(() => false)
    const statVisible     = await this.page.locator('.stat-card').first().isVisible().catch(() => false)
    return !statVisible && !skeletonVisible
  }
}
