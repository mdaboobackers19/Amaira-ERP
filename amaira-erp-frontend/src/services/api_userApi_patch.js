// ✅ PATCH: Add these methods to userApi in src/services/api.js
// Replace the existing userApi block with this:

export const userApi = {
  getAll:         ()           => api.get('/users'),
  getById:        (id)         => api.get(`/users/${id}`),                      // ✅ NEW
  create:         (data)       => api.post('/users/create', data),
  update:         (id, d)      => api.patch(`/users/${id}`, d),
  delete:         (id)         => api.delete(`/users/${id}`),
  resetPassword:  (id, data)   => api.post(`/users/${id}/reset-password`, data),  // ✅ NEW
  getMe:          ()           => api.get('/users/me'),
  updateMe:       (data)       => api.patch('/users/me', data),
  changePassword: (data)       => api.post('/users/me/change-password', data),
}
