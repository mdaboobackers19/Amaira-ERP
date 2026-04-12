import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 60000 })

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

// ── Auth ──────────────────────────────────────────────────
export const authApi = {
  login: (data) => api.post('/auth/login', data),
  me:    ()     => api.get('/auth/me'),
}

// ── Users ─────────────────────────────────────────────────
export const userApi = {
  getAll:          ()           => api.get('/users'),
  getById:         (id)         => api.get(`/users/${id}`),
  create:          (data)       => api.post('/users/create', data),
  update:          (id, d)      => api.patch(`/users/${id}`, d),
  delete:          (id)         => api.delete(`/users/${id}`),
  resetPassword:   (id, data)   => api.post(`/users/${id}/reset-password`, data),
  removeBranch:    (id, branchId) => api.delete(`/users/${id}/branch/${branchId}`),
  searchBranches:  (q)          => api.get(`/users/search-branches?q=${encodeURIComponent(q)}`),
  getMe:           ()           => api.get('/users/me'),
  updateMe:        (data)       => api.patch('/users/me', data),
  changePassword:  (data)       => api.post('/users/me/change-password', data),
}

// ── Brands ────────────────────────────────────────────────
export const brandApi = {
  getAll:     ()         => api.get('/brands'),
  create:     (data)     => api.post('/brands/create', data),
  update:     (id, data) => api.patch(`/brands/${id}`, data),
  delete:     (id)       => api.delete(`/brands/${id}`),
  bulkDelete: (ids)      => api.delete('/brands/bulk', { data: { ids } }),
}

// ── Categories ────────────────────────────────────────────
export const categoryApi = {
  getAll:          ()         => api.get('/categories'),
  getProductTypes: ()         => api.get('/categories/product-types'),
  create:          (data)     => api.post('/categories/create', data),
  update:          (id, data) => api.patch(`/categories/${id}`, data),
  delete:          (id)       => api.delete(`/categories/${id}`),
  bulkDelete:      (ids)      => api.delete('/categories/bulk', { data: { ids } }),
}

// ── Products ──────────────────────────────────────────────
export const productApi = {
  getAll:     ()         => api.get('/products'),
  create:     (data)     => api.post('/products/create', data),
  update:     (id, data) => api.patch(`/products/${id}`, data),
  delete:     (id)       => api.delete(`/products/${id}`),
  bulkDelete: (ids)      => api.delete('/products/bulk', { data: { ids } }),
}

// ── Variants ──────────────────────────────────────────────
export const variantApi = {
  getAll:         ()         => api.get('/variants'),
  create:         (data)     => api.post('/variants/create', data),
  update:         (id, data) => api.patch(`/variants/${id}`, data),
  delete:         (id)       => api.delete(`/variants/${id}`),
  bulkDelete:     (ids)      => api.delete('/variants/bulk', { data: { ids } }),
  getByBarcode:   (barcode)  => api.get(`/variants/barcode/${barcode}`),
  search:         (q)        => api.get(`/variants/search?q=${encodeURIComponent(q)}`),
  getBranchStock: (id)       => api.get(`/variants/${id}/branch-stock`),
}

// ── Sales ─────────────────────────────────────────────────
export const saleApi = {
  getAll:  ()     => api.get('/sales/list'),
  getById: (id)   => api.get(`/sales/${id}`),
  create:  (data) => api.post('/sales/create', data),
}

// ── Stock ─────────────────────────────────────────────────
export const stockApi = {
  create:     (data) => api.post('/stock/create', data),
  approve:    (data) => api.post('/stock/approve', data),
  reject:     (data) => api.post('/stock/reject', data),
  getPending: ()     => api.get('/stock/pending'),
  getLedger:  ()     => api.get('/stock/ledger'),
}

// ── Transfers ─────────────────────────────────────────────
export const transferApi = {
  getAll:  ()     => api.get('/transfer/list'),
  create:  (data) => api.post('/transfer/create', data),
  approve: (data) => api.post('/transfer/approve', data),
  reject:  (data) => api.post('/transfer/reject', data),
}

// ── Returns ───────────────────────────────────────────────
export const returnApi = {
  getAll: ()     => api.get('/returns/list'),
  create: (data) => api.post('/returns/create', data),
}

// ── Offers ────────────────────────────────────────────────
export const offerApi = {
  getAll:  ()         => api.get('/offers'),
  create:  (data)     => api.post('/offers/create', data),
  toggle:  (id)       => api.patch(`/offers/${id}/toggle`),
  delete:  (id)       => api.delete(`/offers/${id}`),
}

// ── GST ───────────────────────────────────────────────────
export const gstApi = {
  getReport:   (month, year) => api.get(`/gst/report${month ? `?month=${month}&year=${year}` : ''}`),
  exportGSTR1: (month, year) => api.get(`/gst/export/gstr1?month=${month}&year=${year}`),
  getRules:    ()            => api.get('/gst/rules'),
  createRule:  (data)        => api.post('/gst/rules', data),
  updateRule:  (id, data)    => api.patch(`/gst/rules/${id}`, data),
  deleteRule:  (id)          => api.delete(`/gst/rules/${id}`),
  simulate:    (price, hsn)  => api.get(`/gst/rules/simulate?price=${price}${hsn?`&hsnCode=${hsn}`:''}`),
}

// ── Expenses ──────────────────────────────────────────────
export const expenseApi = {
  getAll:  ()           => api.get('/expense/list'),
  create:  (data)       => api.post('/expense/create', data),
  update:  (id, data)   => api.patch(`/expense/${id}`, data),
  delete:  (id)         => api.delete(`/expense/${id}`),
}

// ── Reports ───────────────────────────────────────────────
export const reportApi = {
  getSales:     (type = 'monthly') => api.get(`/reports/report?type=${type}`),
  getProfit:    (type = 'monthly') => api.get(`/reports/profit?type=${type}`),
  getAnalytics: (type = 'monthly') => api.get(`/reports/product-analytics?type=${type}`),
  getDeadStock: (days = 30)        => api.get(`/reports/dead-stock?days=${days}`),
}

// ── Dashboard ─────────────────────────────────────────────
export const dashboardApi = {
  getBranch:  () => api.get('/branch/dashboard'),
  getAllBranches: () => api.get('/branch/all'),
}

// ── Company ───────────────────────────────────────────────
export const companyApi = {
  getProfile:    ()     => api.get('/company-profile'),
  updateProfile: (data) => api.patch('/company-profile', data),
}

// ── Notifications ─────────────────────────────────────────
export const notificationApi = {
  getAll:      ()    => api.get('/notifications'),
  markRead:    (id)  => api.patch(`/notifications/${id}/read`),
  markAllRead: ()    => api.patch('/notifications/read-all'),
}

// ── Profile Options (App Config) ─────────────────────────
export const profileOptionApi = {
  getAllWithUser: (username) =>
    api.get('/profileoptions/all' + (username ? `?username=${encodeURIComponent(username)}` : '')),
  getAll:    ()           => api.get('/profileoptions/all'),
  set:       (code, data) => api.put(`/profileoptions/${code}/site-value`, data),
  reset:     (code)       => api.delete(`/profileoptions/${code}/site-value`),
  setUser:   (code, data) => api.put(`/profileoptions/${code}/user-value`, data),
  resetUser: (code, data) => api.delete(`/profileoptions/${code}/user-value`, { data }),
  search:    (q)          => api.get(`/profileoptions?search=${encodeURIComponent(q)}`),
}
