// ✅ FIXED: UsersPage.jsx
// Changes vs original:
//   1. ManagerSearch replaced with standalone fixed component (ESC + debounce + touch)
//   2. Edit modal now closes on ESC key (useEscapeKey hook)
//   3. Edit modal closes on backdrop click (was working, kept consistent)
//   4. Detail panel closes on ESC when no modal open
//   5. useCallback on loadUsers (was causing re-renders)

import { useState, useEffect, useRef, useCallback } from 'react'
import { userApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import ManagerSearch from '../../components/ui/ManagerSearch'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'

const ROLES = ['CASHIER', 'INVENTORY', 'WORKER']

const ROLE_META = {
  OWNER:     { color: 'text-primary',           badge: 'badge-cyan',   perms: 'Full system access' },
  CASHIER:   { color: 'text-emerald-400',        badge: 'badge-green',  perms: 'Sales, Returns, Expenses' },
  INVENTORY: { color: 'text-blue-400',           badge: 'badge-blue',   perms: 'Stock, Transfers, Catalog' },
  WORKER:    { color: 'text-on-surface-variant', badge: 'badge-yellow', perms: 'Dashboard only' },
}

export default function UsersPage() {
  const { isOwner } = useAuth()
  const navigate    = useNavigate()

  const [users,         setUsers]         = useState([])
  const [loading,       setLoading]       = useState(true)
  const [tab,           setTab]           = useState('list')
  const [editUser,      setEditUser]      = useState(null)
  const [detailUser,    setDetailUser]    = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [showResetPwd,  setShowResetPwd]  = useState(false)
  const [newPwd,        setNewPwd]        = useState('')
  const [showHelp,      setShowHelp]      = useState(false)
  const [form,          setForm]          = useState({
    firstName: '', lastName: '', email: '', password: '', role: 'CASHIER', managerId: null,
  })
  const [submitting,    setSubmitting]    = useState(false)

  // ── ESC key handlers ─────────────────────────────────────
  // Priority stack: editUser modal > detailUser panel > help panel
  // Each only fires when its own state is active (active parameter)
  useEscapeKey(useCallback(() => setEditUser(null), []),    !!editUser)
  useEscapeKey(useCallback(() => {
    setDetailUser(null); setShowResetPwd(false)
  }, []), !!detailUser && !editUser)
  useEscapeKey(useCallback(() => setShowHelp(false), []), showHelp && !detailUser && !editUser)

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <span className="material-symbols-outlined text-5xl text-error/30">lock</span>
        <p className="text-on-surface-variant text-sm">Access denied — Owner role required</p>
        <button onClick={() => navigate('/dashboard')} className="btn-secondary text-xs">Go to Dashboard</button>
      </div>
    )
  }

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const r = await userApi.getAll()
      setUsers(Array.isArray(r.data) ? r.data : [])
    } catch { setUsers([]) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadUsers() }, [loadUsers])

  const openDetail = async (u) => {
    setDetailUser(u)
    setShowResetPwd(false)
    setNewPwd('')
    setDetailLoading(true)
    try {
      const r = await userApi.getById(u.id)
      setDetailUser(r.data)
    } catch { /* keep list data */ }
    finally { setDetailLoading(false) }
  }

  const handleCreate = async () => {
    if (!form.firstName || !form.email || !form.password) {
      toast.error('First name, email and password are required'); return
    }
    if (form.password.length < 6) { toast.error('Password must be at least 6 characters'); return }
    setSubmitting(true)
    try {
      await userApi.create(form)
      toast.success('User created!')
      setForm({ firstName: '', lastName: '', email: '', password: '', role: 'CASHIER', managerId: null })
      setTab('list')
      loadUsers()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to create user') }
    finally { setSubmitting(false) }
  }

  const handleUpdate = async () => {
    if (!editUser) return
    setSubmitting(true)
    try {
      await userApi.update(editUser.id, {
        firstName: editUser.firstName,
        lastName:  editUser.lastName,
        role:      editUser.role,
        managerId: editUser.managerId || null,
      })
      toast.success('User updated')
      setEditUser(null)
      if (detailUser?.id === editUser.id) await openDetail(editUser)
      loadUsers()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setSubmitting(false) }
  }

  const handleResetPassword = async () => {
    if (!newPwd || newPwd.length < 6) { toast.error('Password must be at least 6 characters'); return }
    if (!detailUser) return
    setSubmitting(true)
    try {
      await userApi.resetPassword(detailUser.id, { newPassword: newPwd })
      toast.success(`Password for ${detailUser.firstName} reset successfully`)
      setShowResetPwd(false)
      setNewPwd('')
    } catch (e) { toast.error(e.response?.data?.message || 'Reset failed') }
    finally { setSubmitting(false) }
  }

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete user "${name}"? This cannot be undone.`)) return
    try {
      await userApi.delete(id)
      toast.success('User deleted')
      if (detailUser?.id === id) setDetailUser(null)
      loadUsers()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
  }

  const managerName = (u) => {
    const m = users.find(x => x.id === u.managerId)
    return m ? `${m.firstName} ${m.lastName || ''}`.trim() : null
  }

  return (
    <div className="space-y-5 animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            User Management
            <button type="button" onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">Manage team members, roles &amp; permissions</p>
        </div>
        <button type="button"
          onClick={() => setTab(tab === 'create' ? 'list' : 'create')}
          className="btn-primary cursor-pointer">
          <span className="material-symbols-outlined text-sm">
            {tab === 'create' ? 'list' : 'person_add'}
          </span>
          {tab === 'create' ? 'Back to List' : 'New User'}
        </button>
      </div>

      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <div>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(ROLE_META).map(([role, meta]) => (
                  <div key={role} className="text-xs">
                    <span className={`font-semibold ${meta.color}`}>{role}</span>
                    <span className="text-outline ml-2">— {meta.perms}</span>
                  </div>
                ))}
              </div>
              <p className="text-outline text-[10px] mt-2">
                Tip: Press ESC to close panels · Click a row to view user details
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ✅ FIXED: Edit Modal — ESC closes via useEscapeKey hook above */}
      {editUser && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          {/* Backdrop — click closes */}
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setEditUser(null)}
          />
          <div className="relative glass-card w-full max-w-md p-6 animate-slide-up">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-on-surface font-bold text-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-base">edit</span>
                Edit — {editUser.firstName} {editUser.lastName}
              </h3>
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="btn-ghost p-1.5 cursor-pointer"
                title="Close (ESC)"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">First Name</label>
                  <input className="input-field" value={editUser.firstName}
                    onChange={e => setEditUser(p => ({ ...p, firstName: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Last Name</label>
                  <input className="input-field" value={editUser.lastName || ''}
                    onChange={e => setEditUser(p => ({ ...p, lastName: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="label">Role</label>
                <select className="select-field" value={editUser.role}
                  onChange={e => setEditUser(p => ({ ...p, role: e.target.value }))}>
                  {[...ROLES, 'OWNER'].map(r => (
                    <option key={r} value={r}>{r} — {ROLE_META[r]?.perms}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Reports To (Manager)</label>
                {/* ✅ FIXED: Uses standalone ManagerSearch with ESC + debounce */}
                <ManagerSearch
                  value={editUser.managerId}
                  onChange={id => setEditUser(p => ({ ...p, managerId: id }))}
                  allUsers={users}
                  currentUserId={editUser.id}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-5">
              <button type="button"
                onClick={() => setEditUser(null)}
                className="btn-secondary flex-1 justify-center cursor-pointer">
                Cancel
              </button>
              <button type="button"
                onClick={handleUpdate}
                disabled={submitting}
                className="btn-primary flex-1 justify-center cursor-pointer">
                {submitting
                  ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content: list + optional detail side panel */}
      {tab === 'list' ? (
        <div className={`grid gap-5 ${detailUser ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>

          {/* User List */}
          <div className={`glass-card overflow-hidden ${detailUser ? 'lg:col-span-2' : ''}`}>
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
              <h3 className="font-bold text-on-surface text-sm">
                All Users <span className="ml-2 text-outline font-normal">({users.length})</span>
              </h3>
              <button type="button" onClick={loadUsers} className="btn-ghost p-1.5 cursor-pointer" title="Refresh">
                <span className="material-symbols-outlined text-sm">refresh</span>
              </button>
            </div>

            {loading ? (
              <div className="p-12 text-center">
                <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" />
                <p className="text-outline text-sm">Loading users...</p>
              </div>
            ) : users.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <span className="material-symbols-outlined text-5xl text-outline/30 block">manage_accounts</span>
                <p className="text-outline text-sm">No users yet</p>
                <button type="button" onClick={() => setTab('create')} className="btn-primary cursor-pointer">
                  <span className="material-symbols-outlined text-sm">person_add</span> Create First User
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>User</th><th>Employee ID</th><th>Role</th>
                      <th>Manager</th><th>Branches</th><th>Joined</th><th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => {
                      const meta     = ROLE_META[u.role] || ROLE_META.WORKER
                      const mgr      = managerName(u)
                      const isActive = detailUser?.id === u.id
                      return (
                        <tr
                          key={u.id}
                          className={`group cursor-pointer ${isActive ? 'bg-primary/5 border-l-2 border-primary' : ''}`}
                          onClick={() => openDetail(u)}
                        >
                          <td>
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center flex-shrink-0">
                                <span className="text-primary text-xs font-bold">
                                  {(u.firstName?.[0] || '') + (u.lastName?.[0] || '')}
                                </span>
                              </div>
                              <div>
                                <p className="text-on-surface text-xs font-semibold">{u.firstName} {u.lastName}</p>
                                <p className="text-outline text-[10px]">{u.email}</p>
                              </div>
                            </div>
                          </td>
                          <td><span className="font-mono text-[11px] text-outline">{u.employeeId}</span></td>
                          <td><span className={`badge ${meta.badge}`}>{u.role}</span></td>
                          <td className="text-outline text-xs">{mgr || '—'}</td>
                          <td className="text-outline text-xs">{u.userBranches?.length ?? 0}</td>
                          <td className="text-outline text-xs">
                            {u.createdAt ? format(new Date(u.createdAt), 'dd MMM yy') : '—'}
                          </td>
                          <td onClick={e => e.stopPropagation()}>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button type="button"
                                onClick={() => setEditUser({ ...u })}
                                className="p-1.5 rounded hover:bg-primary/10 text-outline hover:text-primary transition-colors cursor-pointer"
                                title="Edit (ESC to close)">
                                <span className="material-symbols-outlined text-sm">edit</span>
                              </button>
                              {u.role !== 'OWNER' && (
                                <button type="button"
                                  onClick={() => handleDelete(u.id, `${u.firstName} ${u.lastName}`)}
                                  className="p-1.5 rounded hover:bg-error/10 text-outline hover:text-error transition-colors cursor-pointer"
                                  title="Delete">
                                  <span className="material-symbols-outlined text-sm">delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── User Detail Side Panel ────────────────────────── */}
          {detailUser && (
            <div className="glass-card overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant/10 flex items-center justify-between">
                <h3 className="text-on-surface font-semibold text-sm">User Detail</h3>
                <button
                  type="button"
                  onClick={() => { setDetailUser(null); setShowResetPwd(false) }}
                  className="btn-ghost p-1 cursor-pointer"
                  title="Close (ESC)"
                >
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              </div>

              {detailLoading ? (
                <div className="p-8 text-center">
                  <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
                </div>
              ) : (
                <div className="p-4 space-y-4 overflow-y-auto">
                  {/* Avatar + name */}
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary/20 to-tertiary/15 border border-primary/20 flex items-center justify-center flex-shrink-0">
                      <span className="text-primary text-base font-bold">
                        {(detailUser.firstName?.[0] || '') + (detailUser.lastName?.[0] || '')}
                      </span>
                    </div>
                    <div>
                      <p className="text-on-surface font-bold text-sm">{detailUser.firstName} {detailUser.lastName}</p>
                      <p className="text-outline text-[10px]">{detailUser.email}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`badge ${ROLE_META[detailUser.role]?.badge || 'badge-cyan'}`}>
                          {detailUser.role}
                        </span>
                        <span className="text-outline text-[10px] font-mono">{detailUser.employeeId}</span>
                      </div>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="space-y-2.5 text-xs">
                    {[
                      { label: 'Email',      value: detailUser.email },
                      { label: 'Employee ID',value: detailUser.employeeId, mono: true },
                      { label: 'Role',       value: detailUser.role },
                      { label: 'Manager',    value: managerName(detailUser) || 'None' },
                      { label: 'Branches',   value: detailUser.userBranches?.map(b => b.branch?.name).join(', ') || 'None' },
                      { label: 'Joined',     value: detailUser.createdAt ? format(new Date(detailUser.createdAt), 'dd MMM yyyy') : '—' },
                    ].map(({ label, value, mono }) => (
                      <div key={label} className="flex items-start gap-2">
                        <span className="text-outline w-24 flex-shrink-0">{label}</span>
                        <span className={`text-on-surface font-medium break-all ${mono ? 'font-mono text-[10px]' : ''}`}>
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="border-t border-outline-variant/15 pt-3 space-y-2">
                    <button type="button"
                      onClick={() => setEditUser({ ...detailUser })}
                      className="w-full btn-secondary justify-center text-xs cursor-pointer">
                      <span className="material-symbols-outlined text-sm">edit</span>
                      Edit User
                    </button>

                    {detailUser.role !== 'OWNER' && (
                      <div>
                        {!showResetPwd ? (
                          <button type="button"
                            onClick={() => setShowResetPwd(true)}
                            className="w-full btn-ghost justify-center text-xs text-yellow-400 hover:bg-yellow-400/10 cursor-pointer">
                            <span className="material-symbols-outlined text-sm">key</span>
                            Reset Password
                          </button>
                        ) : (
                          <div className="space-y-2 p-3 bg-yellow-400/5 border border-yellow-400/20 rounded-xl">
                            <p className="text-yellow-400 text-[10px] font-semibold">
                              Reset password for {detailUser.firstName}
                            </p>
                            <input
                              type="password"
                              className="input-field text-xs py-2"
                              placeholder="New password (min 6 chars)"
                              value={newPwd}
                              onChange={e => setNewPwd(e.target.value)}
                              onKeyDown={e => e.key === 'Enter' && handleResetPassword()}
                              autoFocus
                            />
                            {newPwd && newPwd.length < 6 && (
                              <p className="text-error text-[10px]">Too short — minimum 6 characters</p>
                            )}
                            <div className="flex gap-2">
                              <button type="button"
                                onClick={() => { setShowResetPwd(false); setNewPwd('') }}
                                className="btn-ghost text-xs flex-1 justify-center cursor-pointer">
                                Cancel
                              </button>
                              <button type="button"
                                onClick={handleResetPassword}
                                disabled={submitting || newPwd.length < 6}
                                className="btn-primary text-xs flex-1 justify-center cursor-pointer">
                                {submitting
                                  ? <div className="w-3 h-3 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                                  : 'Reset'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {detailUser.role !== 'OWNER' && (
                      <button type="button"
                        onClick={() => handleDelete(detailUser.id, `${detailUser.firstName} ${detailUser.lastName}`)}
                        className="w-full btn-ghost justify-center text-xs text-error hover:bg-error/10 cursor-pointer">
                        <span className="material-symbols-outlined text-sm">delete</span>
                        Delete User
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ── Create User Form ─────────────────────────────── */
        <div className="max-w-lg space-y-4">
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-base">person_add</span>
              <h3 className="text-on-surface font-semibold text-sm">Create New User</h3>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">First Name *</label>
                  <input className="input-field" placeholder="First name"
                    value={form.firstName} onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Last Name</label>
                  <input className="input-field" placeholder="Last name"
                    value={form.lastName} onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="label">Email Address *</label>
                <input type="email" className="input-field" placeholder="user@amaira.com"
                  value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
              </div>
              <div>
                <label className="label">Password *</label>
                <input type="password" className="input-field" placeholder="Minimum 6 characters"
                  value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
                {form.password && form.password.length < 6 && (
                  <p className="text-error text-[10px] mt-1">Too short — minimum 6 characters</p>
                )}
              </div>
              <div>
                <label className="label">Role</label>
                <select className="select-field" value={form.role}
                  onChange={e => setForm(p => ({ ...p, role: e.target.value }))}>
                  {ROLES.map(r => (
                    <option key={r} value={r}>{r} — {ROLE_META[r]?.perms}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Reports To (Manager) — optional</label>
                {/* ✅ FIXED: standalone ManagerSearch with ESC + debounce fixes */}
                <ManagerSearch
                  value={form.managerId}
                  onChange={id => setForm(p => ({ ...p, managerId: id }))}
                  allUsers={users}
                  currentUserId={null}
                />
              </div>
              <button type="button"
                onClick={handleCreate}
                disabled={submitting}
                className="btn-primary w-full justify-center py-2.5 cursor-pointer">
                {submitting
                  ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  : <><span className="material-symbols-outlined text-sm">person_add</span>Create User</>}
              </button>
            </div>
          </div>

          <div className="glass-card p-5">
            <p className="text-outline text-[10px] uppercase tracking-wider mb-3">Role Reference</p>
            <div className="space-y-2">
              {Object.entries(ROLE_META).map(([role, meta]) => (
                <div key={role} className="flex items-start gap-3 text-xs">
                  <span className={`font-semibold w-20 flex-shrink-0 ${meta.color}`}>{role}</span>
                  <span className="text-outline">{meta.perms}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
