import { useState, useEffect } from 'react'
import { userApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import toast from 'react-hot-toast'

export default function MyProfilePage() {
  const { user, logout } = useAuth()

  const [profile,   setProfile]   = useState({ firstName: '', lastName: '', email: '',employeeId: '' })
  const [passwords, setPasswords] = useState({ current: '', newPass: '', confirm: '' })
  const [theme,     setTheme]     = useState(() => localStorage.getItem('theme') || 'dark')
  const [saving,    setSaving]    = useState(false)
  const [changing,  setChanging]  = useState(false)
  const [tab,       setTab]       = useState('profile')  // 'profile' | 'security' | 'preferences'
  const employeeId = profile.employeeId || user?.employeeId

  useEffect(() => {
    userApi.getMe()
      .then(r => setProfile({ firstName: r.data.firstName || '', lastName: r.data.lastName || '', email: r.data.email || '',employeeId: r.data.employeeId || '' }))
      .catch(() => {
        // Fallback to auth context
        if (user) setProfile({ firstName: user.firstName || '', lastName: user.lastName || '', email: user.email || '',employeeId: user.employeeId })
      })
  }, [user])

  // Sync theme preference to DOM
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'light') root.classList.add('light')
    else root.classList.remove('light')
    localStorage.setItem('theme', theme)
  }, [theme])

  const handleSaveProfile = async () => {
    if (!profile.firstName.trim()) { toast.error('First name is required'); return }
    setSaving(true)
    try {
      const r = await userApi.updateMe({ firstName: profile.firstName, lastName: profile.lastName })
      setProfile(p => ({ ...p, ...r.data.user }))
      // Update localStorage user cache
      const cached = JSON.parse(localStorage.getItem('user') || '{}')
      localStorage.setItem('user', JSON.stringify({ ...cached, firstName: profile.firstName, lastName: profile.lastName }))
      toast.success('Profile updated!')
    } catch (e) { toast.error(e.response?.data?.message || 'Save failed') }
    finally { setSaving(false) }
  }

  const handleChangePassword = async () => {
    if (!passwords.current) { toast.error('Current password required'); return }
    if (passwords.newPass.length < 6) { toast.error('New password must be 6+ characters'); return }
    if (passwords.newPass !== passwords.confirm) { toast.error('Passwords do not match'); return }

    setChanging(true)
    try {
      await userApi.changePassword({ currentPassword: passwords.current, newPassword: passwords.newPass })
      toast.success('Password changed successfully!')
      setPasswords({ current: '', newPass: '', confirm: '' })
    } catch (e) { toast.error(e.response?.data?.message || 'Password change failed') }
    finally { setChanging(false) }
  }

  const initials = `${profile.firstName?.[0] || ''}${profile.lastName?.[0] || ''}`.toUpperCase() || employeeId?.[0] || 'A'

  return (
    <div className="space-y-5 animate-fade-in max-w-2xl">

      {/* ── Profile Header ─── */}
      <div className="glass-card p-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/30 to-secondary/30 border border-primary/30 flex items-center justify-center flex-shrink-0">
            <span className="text-primary text-2xl font-bold">{initials}</span>
          </div>
          <div>
            <h2 className="text-on-surface font-bold text-lg leading-tight">
              {profile.firstName} {profile.lastName}
            </h2>
            <p className="text-on-surface-variant text-sm mt-0.5">{profile.email}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="badge badge-cyan text-[10px]">{user?.role || '—'}</span>
              <span className="text-outline text-[10px] font-mono"> {employeeId || '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Tabs ─── */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {[
          { key: 'profile',     icon: 'person',     label: 'Profile' },
          { key: 'security',    icon: 'lock',        label: 'Security' },
          { key: 'preferences', icon: 'palette',     label: 'Preferences' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all
              ${tab === t.key ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Profile Tab ─── */}
      {tab === 'profile' && (
        <div className="glass-card overflow-hidden animate-slide-up">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-base">person</span>
            <h3 className="text-on-surface font-semibold text-sm">Personal Information</h3>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">First Name *</label>
                <input className="input-field" value={profile.firstName}
                  onChange={e => setProfile(p => ({ ...p, firstName: e.target.value }))} />
              </div>
              <div>
                <label className="label">Last Name</label>
                <input className="input-field" value={profile.lastName}
                  onChange={e => setProfile(p => ({ ...p, lastName: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="label">Email Address</label>
              <input className="input-field opacity-60" value={profile.email} disabled
                title="Email cannot be changed. Contact admin." />
              <p className="text-outline text-[10px] mt-1">Email cannot be changed. Contact your admin.</p>
            </div>
            <div>
              <label className="label">Role</label>
              <input className="input-field opacity-60" value={user?.role || ''} disabled
                title="Role is assigned by Owner." />
              <p className="text-outline text-[10px] mt-1">Role is assigned by Owner. Contact admin to change.</p>
            </div>
            <button onClick={handleSaveProfile} disabled={saving} className="btn-primary">
              {saving
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <><span className="material-symbols-outlined text-sm">save</span>Save Profile</>
              }
            </button>
          </div>
        </div>
      )}

      {/* ── Security Tab ─── */}
      {tab === 'security' && (
        <div className="glass-card overflow-hidden animate-slide-up">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-base">lock</span>
            <h3 className="text-on-surface font-semibold text-sm">Change Password</h3>
          </div>
          <div className="p-5 space-y-4">
            <div className="p-4 bg-yellow-400/5 border border-yellow-400/20 rounded-xl text-xs text-yellow-400">
              <span className="material-symbols-outlined text-sm mr-1 align-middle">warning</span>
              After changing your password you will remain logged in on this device.
            </div>
            <div>
              <label className="label">Current Password *</label>
              <input type="password" className="input-field" placeholder="Enter current password"
                value={passwords.current} onChange={e => setPasswords(p => ({ ...p, current: e.target.value }))} />
            </div>
            <div>
              <label className="label">New Password *</label>
              <input type="password" className="input-field" placeholder="Minimum 6 characters"
                value={passwords.newPass} onChange={e => setPasswords(p => ({ ...p, newPass: e.target.value }))} />
              {passwords.newPass && passwords.newPass.length < 6 && (
                <p className="text-error text-[10px] mt-1">Too short — minimum 6 characters</p>
              )}
            </div>
            <div>
              <label className="label">Confirm New Password *</label>
              <input type="password" className="input-field" placeholder="Repeat new password"
                value={passwords.confirm} onChange={e => setPasswords(p => ({ ...p, confirm: e.target.value }))} />
              {passwords.confirm && passwords.newPass !== passwords.confirm && (
                <p className="text-error text-[10px] mt-1">Passwords do not match</p>
              )}
              {passwords.confirm && passwords.newPass === passwords.confirm && passwords.confirm.length >= 6 && (
                <p className="text-emerald-400 text-[10px] mt-1">✓ Passwords match</p>
              )}
            </div>
            <button onClick={handleChangePassword} disabled={changing} className="btn-primary">
              {changing
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <><span className="material-symbols-outlined text-sm">key</span>Change Password</>
              }
            </button>
          </div>
        </div>
      )}

      {/* ── Preferences Tab ─── */}
      {tab === 'preferences' && (
        <div className="glass-card overflow-hidden animate-slide-up">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-base">palette</span>
            <h3 className="text-on-surface font-semibold text-sm">Display Preferences</h3>
          </div>
          <div className="p-5 space-y-5">

            {/* Theme */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-on-surface text-sm font-semibold">App Theme</p>
                <p className="text-on-surface-variant text-xs mt-0.5">Choose your preferred interface style</p>
              </div>
              <div className="flex items-center gap-2 p-1 bg-surface-container rounded-xl border border-outline-variant/15">
                {[
                  { value: 'dark',  icon: 'dark_mode',  label: 'Dark' },
                  { value: 'light', icon: 'light_mode', label: 'Light' },
                ].map(t => (
                  <button key={t.value} onClick={() => setTheme(t.value)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                      ${theme === t.value ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
                    <span className="material-symbols-outlined text-sm">{t.icon}</span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Session info */}
            <div className="border-t border-outline-variant/10 pt-4">
              <p className="text-on-surface text-sm font-semibold mb-3">Session</p>
              <div className="space-y-2 text-xs">
                {[
                  { label: 'Employee ID',   value: employeeId || '—' },
                  { label: 'Role',          value: user?.role || '—' },
                  { label: 'Theme',         value: theme === 'dark' ? 'Dark Mode' : 'Light Mode' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-on-surface-variant">{label}</span>
                    <span className="text-on-surface font-medium">{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Danger zone */}
            <div className="border-t border-outline-variant/10 pt-4">
              <p className="text-error text-sm font-semibold mb-2">Sign Out</p>
              <button onClick={() => { logout(); window.location.href = '/login' }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl border border-error/25 bg-error/5 text-error hover:bg-error/10 transition-colors text-sm font-medium">
                <span className="material-symbols-outlined text-sm">logout</span>
                Sign Out of Amaira ERP
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
