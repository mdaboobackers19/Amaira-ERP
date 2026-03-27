import { useState, useEffect, useRef } from 'react'
import { userApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { Plus, Users, ShieldAlert, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'

const ROLES = ['CASHIER', 'INVENTORY', 'WORKER']

export default function UsersPage() {
  const { isOwner } = useAuth()
  const navigate    = useNavigate()

  const [form,       setForm]       = useState({ firstName: '', lastName: '', email: '', password: '', role: 'CASHIER', managerId: '' })
  const [submitting, setSubmitting] = useState(false)
  const [created,    setCreated]    = useState([])
  const [managers,   setManagers]   = useState([])     // all users for manager dropdown
  const [managerQ,   setManagerQ]   = useState('')     // search query
  const [showMgrDD,  setShowMgrDD]  = useState(false)  // dropdown visibility
  const mgrRef = useRef()

  // Load existing users for manager dropdown
  // Note: user_routes.js only has POST /create — no GET all endpoint
  // If the route doesn't exist, manager dropdown simply won't load
  useEffect(() => {
    userApi.getAll()
      .then(r => {
        const users = Array.isArray(r.data) ? r.data : []
        setManagers(users)
      })
      .catch(() => {
        // GET /users not available — manager dropdown will be empty
        // This is expected if backend hasn't added the route yet
        setManagers([])
      })
  }, [])

  // Close manager dropdown on outside click
  useEffect(() => {
    const handler = (e) => { if (mgrRef.current && !mgrRef.current.contains(e.target)) setShowMgrDD(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <ShieldAlert size={40} className="text-red-500/50" />
        <p className="text-on-surface-variant text-sm">Access denied — OWNER role required</p>
        <button onClick={() => navigate('/dashboard')} className="btn-secondary text-xs">Go to Dashboard</button>
      </div>
    )
  }

  const filteredManagers = managers.filter(u =>
    `${u.firstName} ${u.lastName} ${u.employeeId}`.toLowerCase().includes(managerQ.toLowerCase())
  )

  const selectedManager = managers.find(u => u.id === form.managerId)

  const handleSubmit = async () => {
    if (!form.firstName || !form.email || !form.password) {
      toast.error('First name, email and password required'); return
    }
    setSubmitting(true)
    try {
      const r = await userApi.create({
        ...form,
        managerId: form.managerId || undefined,
      })
      toast.success(`User ${r.data.user.employeeId} created!`)
      setCreated(prev => [r.data.user, ...prev])
      setForm({ firstName: '', lastName: '', email: '', password: '', role: 'CASHIER', managerId: '' })
      setManagerQ('')
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to create user') }
    finally { setSubmitting(false) }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="page-title">User Management</h1>
        <p className="page-subtitle">Create and manage team members — OWNER only</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Form */}
        <div className="card">
          <div className="card-header flex items-center gap-2">
            <Plus size={14} className="text-primary" />
            <h3 className="text-on-surface font-medium text-sm">Create New User</h3>
          </div>
          <div className="card-body space-y-4">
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
              <input type="email" className="input-field" placeholder="user@company.com"
                value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
            </div>
            <div>
              <label className="label">Password *</label>
              <input type="password" className="input-field" placeholder="Minimum 8 characters"
                value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
            </div>
            <div>
              <label className="label">Role</label>
              <select className="select-field" value={form.role}
                onChange={e => setForm(p => ({ ...p, role: e.target.value }))}>
                {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              <p className="text-outline text-[10px] mt-1">
                CASHIER → Sales &amp; Returns · INVENTORY → Stock &amp; Transfers · WORKER → View only
              </p>
            </div>

            {/* Manager — searchable dropdown */}
            <div ref={mgrRef}>
              <label className="label">Reports To (Manager)</label>
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
                <input
                  className="input-field pl-9"
                  placeholder="Search by name or employee ID..."
                  value={showMgrDD ? managerQ : (selectedManager ? `${selectedManager.firstName} ${selectedManager.lastName} (${selectedManager.employeeId})` : '')}
                  onFocus={() => { setShowMgrDD(true); setManagerQ('') }}
                  onChange={e => { setManagerQ(e.target.value); setShowMgrDD(true) }}
                />
                {form.managerId && (
                  <button onClick={() => { setForm(p => ({ ...p, managerId: '' })); setManagerQ('') }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface text-xs">✕</button>
                )}
              </div>
              {showMgrDD && (
                <div className="border border-outline-variant/15 rounded-lg bg-surface-container mt-1 overflow-hidden shadow-card max-h-44 overflow-y-auto z-10 relative">
                  <button onClick={() => { setForm(p => ({ ...p, managerId: '' })); setManagerQ(''); setShowMgrDD(false) }}
                    className="w-full text-left px-3 py-2 text-xs text-outline hover:bg-surface-container-high border-b border-outline-variant/15">
                    — No manager
                  </button>
                  {filteredManagers.length === 0
                    ? <p className="px-3 py-2 text-xs text-outline">No matches</p>
                    : filteredManagers.map(u => (
                      <button key={u.id}
                        onClick={() => { setForm(p => ({ ...p, managerId: u.id })); setManagerQ(''); setShowMgrDD(false) }}
                        className={`w-full text-left px-3 py-2.5 text-xs hover:bg-surface-container-high transition-colors border-b border-outline-variant/10 last:border-0
                          ${form.managerId === u.id ? 'text-primary' : 'text-on-surface-variant'}`}>
                        <p className="font-medium">{u.firstName} {u.lastName}</p>
                        <p className="text-outline text-[10px]">{u.employeeId} · {u.role}</p>
                      </button>
                    ))}
                </div>
              )}
            </div>

            <button onClick={handleSubmit} disabled={submitting} className="btn-primary w-full justify-center py-2.5">
              <Plus size={14} />
              {submitting ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </div>

        {/* Recently Created */}
        <div className="card overflow-hidden">
          <div className="card-header flex items-center gap-2">
            <Users size={14} className="text-primary" />
            <h3 className="text-on-surface font-medium text-sm">Recently Created</h3>
          </div>
          {created.length === 0 ? (
            <div className="card-body py-12 text-center">
              <Users size={32} className="mx-auto mb-3 text-outline opacity-20" />
              <p className="text-outline text-sm">No users created in this session</p>
            </div>
          ) : (
            <div className="divide-y divide-surface-3">
              {created.map(u => (
                <div key={u.id} className="px-5 py-3 flex items-center gap-3 animate-slide-up">
                  <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center flex-shrink-0">
                    <span className="text-primary text-xs font-semibold">{u.firstName?.[0]}{u.lastName?.[0]}</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-on-surface text-sm font-medium">{u.firstName} {u.lastName}</p>
                    <p className="text-outline text-xs">{u.role}</p>
                  </div>
                  <span className="font-mono text-[10px] badge badge-cyan">{u.employeeId}</span>
                </div>
              ))}
            </div>
          )}

          {/* Role reference */}
          <div className="border-t border-outline-variant/15 p-4">
            <p className="section-label mb-3">Role Permissions</p>
            <div className="space-y-2">
              {[
                { role: 'CASHIER',   color: 'text-primary',   perms: 'Sales, Returns, View products' },
                { role: 'INVENTORY', color: 'text-blue-400',    perms: 'Stock, Transfers, View variants' },
                { role: 'WORKER',    color: 'text-on-surface-variant',   perms: 'Dashboard only' },
              ].map(({ role, color, perms }) => (
                <div key={role} className="flex items-start gap-2 text-xs">
                  <span className={`font-semibold w-20 flex-shrink-0 ${color}`}>{role}</span>
                  <span className="text-outline">{perms}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
