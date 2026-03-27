import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 30000 })

api.interceptors.request.use((config) => {
  const token    = localStorage.getItem('token')
  const branchId = localStorage.getItem('activeBranchId')
  if (token)    config.headers.Authorization   = `Bearer ${token}`
  if (branchId) config.headers['x-branch-id'] = branchId
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) { localStorage.clear(); window.location.href = '/login' }
    return Promise.reject(err)
  }
)

export default api

// Auth
export const authApi = {
  login: (data) => api.post('/auth/login', data),
  me:    ()     => api.get('/auth/me'),
}

// Users
export const userApi = {
  // Note: /users endpoint may not exist in all backends; returns [] on error in UsersPage
  getAll:  ()     => api.get('/users'),
  create:  (data) => api.post('/users/create', data),
}

// Brands
export const brandApi = {
  getAll: ()     => api.get('/brands'),
  create: (data) => api.post('/brands/create', data),
}

// Categories
export const categoryApi = {
  getAll:          () => api.get('/categories'),
  getProductTypes: () => api.get('/categories/product-types'),
  create:  (data)  => api.post('/categories/create', data),
}

// Products
export const productApi = {
  create: (data) => api.post('/products/create', data),
}

// Variants — include branch stock info
export const variantApi = {
  getAll:       ()        => api.get('/variants'),
  create:       (data)    => api.post('/variants/create', data),
  getByBarcode: (barcode) => api.get(`/variants/barcode/${barcode}`),
  // Backend searchVariants endpoint — returns top 10 matches
  search:       (q)       => api.get(`/variants/search?q=${encodeURIComponent(q)}`),
}

// Sales
export const saleApi = {
  getAll: () => api.get('/sales/list'),
  create: (data) => api.post('/sales/create', data),
}

// Stock — backend prefix is /api/stock
export const stockApi = {
  create:     (data) => api.post('/stock/create', data),
  approve:    (data) => api.post('/stock/approve', data),
  reject:     (data) => api.post('/stock/reject', data),
  getPending: ()     => api.get('/stock/pending'),
  getLedger:  ()     => api.get('/stock/ledger'),
}

// Transfer — backend prefix is /api/transfer (singular)
export const transferApi = {
  create:  (data) => api.post('/transfer/create', data),
  approve: (data) => api.post('/transfer/approve', data),
  getAll:  ()     => api.get('/transfer/list'),
}

// Returns
export const returnApi = {
  create: (data) => api.post('/returns/create', data),
}

// Offers
export const offerApi = {
  create:         (data) => api.post('/offers/create', data),
  getPerformance: ()     => api.get('/offers/performance'),
}

// Expenses — backend prefix is /api/expense (singular)
export const expenseApi = {
  getAll: () => api.get('/expense/list'),
  create: (data) => api.post('/expense/create', data),
}

// Reports
export const reportApi = {
  getSales:      () => api.get('/reports/report'),
  getProfit:     () => api.get('/reports/profit'),
  getAnalytics:  () => api.get('/reports/product-analytics'),
  getDeadStock:  () => api.get('/reports/dead-stock'),
  getGSTSummary: () => api.get('/reports/gst-summary'),
}

// GST
export const gstApi = {
  getReport: () => api.get('/gst/report'),
}

// Dashboard — backend prefix is /api/branch (not branch-dashboard)
export const dashboardApi = {
  getBranch: () => api.get('/branch/dashboard'),
}

// Company / Branch info
export const companyApi = {
  getProfile: () => api.get('/company-profile'),
}
