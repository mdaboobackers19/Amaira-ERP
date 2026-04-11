// ✅ FIXED: AppLayout.jsx
// Root causes:
//   1. Notification panel / profile dropdown had NO ESC handler
//   2. Individual "mark as read" per notification was never wired up
//   3. markAllRead had no loading state or user-facing error feedback
//   4. "Mark all read" button only showed when unreadCount > 0,
//      but individual items had no per-item read button

import { useState, useEffect, useCallback, useRef } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { notificationApi } from '../../services/api'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { format } from 'date-fns'

const NAV_ITEMS = [
  { to: '/dashboard',  icon: 'dashboard',        label: 'Dashboard',  roles: ['OWNER','CASHIER','INVENTORY','WORKER'] },
  { to: '/sales',      icon: 'point_of_sale',    label: 'Sales',      roles: ['OWNER','CASHIER'] },
  { to: '/products',   icon: 'inventory_2',      label: 'Catalog',    roles: ['OWNER'] },
  { to: '/stock',      icon: 'warehouse',         label: 'Stock',      roles: ['OWNER','INVENTORY'] },
  { to: '/transfers',  icon: 'swap_horiz',        label: 'Transfers',  roles: ['OWNER','INVENTORY'] },
  { to: '/returns',    icon: 'assignment_return', label: 'Returns',    roles: ['OWNER','CASHIER'] },
  { to: '/offers',     icon: 'local_offer',       label: 'Offers',     roles: ['OWNER'] },
  { to: '/expenses',   icon: 'receipt_long',      label: 'Expenses',   roles: ['OWNER','CASHIER','INVENTORY'] },
  { to: '/gst',        icon: 'account_balance',   label: 'GST',        roles: ['OWNER'] },
  { to: '/reports',    icon: 'bar_chart_4_bars',  label: 'Reports',    roles: ['OWNER'] },
]

export default function AppLayout() {
  const { user, branches, activeBranch, setActiveBranch, logout } = useAuth()
  const navigate  = useNavigate()
  const location  = useLocation()

  const [collapsed,      setCollapsed]      = useState(false)
  const [branchOpen,     setBranchOpen]     = useState(false)
  const [darkMode,       setDarkMode]       = useState(() => localStorage.getItem('theme') !== 'light')
  const [notifications,  setNotifications]  = useState([])
  const [showNotif,      setShowNotif]      = useState(false)
  const [showProfile,    setShowProfile]    = useState(false)
  const [popup,          setPopup]          = useState(null)
  const [markingAll,     setMarkingAll]     = useState(false)
  const [markingId,      setMarkingId]      = useState(null)  // individual mark-read
  const [notifError,     setNotifError]     = useState(null)

  const role     = user?.role || ''
  const visible  = NAV_ITEMS.filter(n => n.roles.includes(role))
  const initials = `${user?.firstName?.[0]||''}${user?.lastName?.[0]||''}`.toUpperCase() || 'A'

  // ── Theme ──────────────────────────────────────────────────
  useEffect(() => {
    const root = document.documentElement
    if (darkMode) { root.classList.remove('light'); localStorage.setItem('theme','dark') }
    else          { root.classList.add('light');    localStorage.setItem('theme','light') }
  }, [darkMode])

  // ── Notifications ──────────────────────────────────────────
  const loadNotifications = useCallback(async () => {
    try {
      const r    = await notificationApi.getAll()
      const data = r.data || []
      setNotifications(data)
      setNotifError(null)
      const newest = data.find(n => n.status === 'PENDING')
      if (newest && newest.id !== localStorage.getItem('last_notif_popup')) {
        setPopup(newest)
        localStorage.setItem('last_notif_popup', newest.id)
        setTimeout(() => setPopup(null), 3500)
      }
    } catch { setNotifications([]) }
  }, [])

  useEffect(() => {
    loadNotifications()
    const t = setInterval(loadNotifications, 60000)
    return () => clearInterval(t)
  }, [loadNotifications])

  const unreadCount = notifications.filter(n => n.status === 'PENDING').length

  // ── Mark all read — with loading state + error feedback ────
  const markAllRead = async () => {
    if (markingAll || unreadCount === 0) return
    setMarkingAll(true)
    setNotifError(null)
    // Optimistic update first
    setNotifications(p => p.map(n => ({ ...n, status: 'READ' })))
    try {
      await notificationApi.markAllRead()
    } catch {
      // Rollback optimistic update on failure
      setNotifError('Failed to mark all as read')
      loadNotifications()
    } finally {
      setMarkingAll(false)
    }
  }

  // ── Mark single notification as read ──────────────────────
  const markOneRead = async (id) => {
    if (markingId === id) return
    const notif = notifications.find(n => n.id === id)
    if (!notif || notif.status === 'READ') return

    setMarkingId(id)
    // Optimistic update
    setNotifications(p => p.map(n => n.id === id ? { ...n, status: 'READ' } : n))
    try {
      await notificationApi.markRead(id)
    } catch {
      // Rollback on failure
      setNotifications(p => p.map(n => n.id === id ? { ...n, status: 'PENDING' } : n))
    } finally {
      setMarkingId(null)
    }
  }

  // ── Close all panels ───────────────────────────────────────
  const closeAll = useCallback(() => {
    setShowNotif(false)
    setShowProfile(false)
    setBranchOpen(false)
  }, [])

  // ── ESC key closes whichever panel is open ─────────────────
  // ✅ FIX: Notification panel and profile dropdown now close on ESC
  useEscapeKey(closeAll, showNotif || showProfile || branchOpen)

  return (
    <div className={`flex h-screen overflow-hidden bg-surface-dim relative ${darkMode ? '' : 'light'}`}>
      <div className="bg-orbs" />

      {/* ── 3-Second popup notification ─────────────────── */}
      {popup && (
        <div className="fixed bottom-6 right-6 z-[300] glass-card p-4 max-w-sm animate-slide-up cursor-pointer border border-primary/10"
             onClick={() => setPopup(null)}>
          <div className="flex items-start gap-3">
            <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 animate-pulse
              ${popup.type==='ERROR'?'bg-error':popup.type==='WARNING'?'bg-yellow-400':popup.type==='SUCCESS'?'bg-emerald-400':'bg-primary'}`} />
            <div className="flex-1 min-w-0">
              <p className="text-on-surface text-xs font-semibold">{popup.title}</p>
              <p className="text-on-surface-variant text-[11px] mt-0.5">{popup.message}</p>
            </div>
            <span className="text-outline text-xs">✕</span>
          </div>
        </div>
      )}

      {/* ── Notification Panel ──────────────────────────── */}
      {showNotif && (
        <>
          {/* Backdrop — click outside closes panel */}
          <div className="fixed inset-0 z-[90]" onClick={closeAll} />
          <div className="fixed top-14 right-4 z-[100] w-80 glass-card shadow-glass overflow-hidden animate-slide-up">
            <div className="px-4 py-3 border-b border-outline-variant/15 flex items-center justify-between">
              <h3 className="text-on-surface font-semibold text-sm">Notifications</h3>
              <div className="flex items-center gap-2">
                {/* ✅ FIX: Mark All Read — loading state + always visible when unread exist */}
                {unreadCount > 0 && (
                  <button
                    onClick={markAllRead}
                    disabled={markingAll}
                    className="text-primary text-xs hover:underline disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                  >
                    {markingAll && (
                      <div className="w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                    )}
                    {markingAll ? 'Marking...' : `Mark all read (${unreadCount})`}
                  </button>
                )}
                <button
                  onClick={loadNotifications}
                  className="text-outline hover:text-on-surface cursor-pointer"
                  title="Refresh"
                >
                  <span className="material-symbols-outlined text-sm">refresh</span>
                </button>
                {/* ✅ FIX: Explicit close button */}
                <button
                  onClick={() => setShowNotif(false)}
                  className="text-outline hover:text-on-surface cursor-pointer"
                  title="Close (ESC)"
                >
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              </div>
            </div>

            {/* Error state */}
            {notifError && (
              <div className="px-4 py-2 bg-error/10 border-b border-error/20">
                <p className="text-error text-xs">{notifError}</p>
              </div>
            )}

            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <span className="material-symbols-outlined text-3xl text-outline/20 block">notifications</span>
                  <p className="text-outline text-sm">No notifications</p>
                </div>
              ) : (
                notifications.slice(0, 20).map(n => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 border-b border-outline-variant/8 group transition-colors
                      ${n.status==='PENDING' ? 'bg-primary/5 hover:bg-primary/8' : 'hover:bg-surface-container/30'}`}
                  >
                    <div className="flex items-start gap-2">
                      {/* Status dot */}
                      <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 transition-colors
                        ${n.status==='PENDING'
                          ? n.type==='ERROR'   ? 'bg-error'
                          : n.type==='WARNING' ? 'bg-yellow-400'
                          : n.type==='SUCCESS' ? 'bg-emerald-400'
                          : 'bg-primary'
                          : 'bg-outline/30'}`} />

                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-medium ${n.status==='PENDING' ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                          {n.title}
                        </p>
                        <p className="text-on-surface-variant text-[10px] mt-0.5 leading-relaxed">{n.message}</p>
                        {n.createdAt && (
                          <p className="text-outline text-[10px] mt-0.5">
                            {format(new Date(n.createdAt), 'dd MMM, HH:mm')}
                          </p>
                        )}
                      </div>

                      {/* ✅ FIX: Per-notification mark-as-read button */}
                      {n.status === 'PENDING' && (
                        <button
                          onClick={() => markOneRead(n.id)}
                          disabled={markingId === n.id}
                          title="Mark as read"
                          className="opacity-0 group-hover:opacity-100 flex-shrink-0 p-1 rounded text-outline hover:text-primary transition-all cursor-pointer disabled:opacity-30"
                        >
                          {markingId === n.id
                            ? <div className="w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                            : <span className="material-symbols-outlined text-[14px]">done</span>
                          }
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            {notifications.length > 0 && (
              <div className="px-4 py-2 border-t border-outline-variant/10 flex justify-between items-center">
                <span className="text-outline text-[10px]">
                  {unreadCount} unread · ESC to close
                </span>
                {notifications.length >= 20 && (
                  <span className="text-outline text-[10px]">Showing last 20</span>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Profile Dropdown ─────────────────────────────── */}
      {showProfile && (
        <>
          <div className="fixed inset-0 z-[90]" onClick={closeAll} />
          <div className="fixed top-14 right-4 z-[100] w-72 glass-card shadow-glass overflow-hidden animate-slide-up">
            <div className="px-4 py-4 border-b border-outline-variant/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-tertiary/15 border border-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-primary text-sm font-bold">{initials}</span>
                </div>
                <div>
                  <p className="text-on-surface text-sm font-semibold">{user?.firstName} {user?.lastName}</p>
                  <p className="text-on-surface-variant text-xs">{user?.email}</p>
                  <span className="badge badge-cyan text-[10px] mt-0.5 inline-block">{user?.role}</span>
                </div>
              </div>
            </div>
            <div className="p-2 space-y-0.5">
              <button onClick={() => { closeAll(); navigate('/my-profile') }}
                className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all text-sm cursor-pointer">
                <span className="material-symbols-outlined text-base">person</span>My Profile
              </button>
              <div className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-3 text-on-surface-variant text-sm">
                  <span className="material-symbols-outlined text-base">{darkMode ? 'dark_mode' : 'light_mode'}</span>
                  {darkMode ? 'Dark Mode' : 'Light Mode'}
                </div>
                <button onClick={() => setDarkMode(!darkMode)}
                  className={`w-10 h-5 rounded-full relative transition-colors cursor-pointer ${darkMode ? 'bg-primary/30' : 'bg-surface-container-high border border-outline-variant/20'}`}>
                  <div className={`w-4 h-4 rounded-full absolute top-0.5 transition-all ${darkMode ? 'right-0.5 bg-primary' : 'left-0.5 bg-on-surface-variant/50'}`} />
                </button>
              </div>
              {role === 'OWNER' && (
                <>
                  <button onClick={() => { closeAll(); navigate('/app-config') }}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all text-sm cursor-pointer">
                    <span className="material-symbols-outlined text-base">tune</span>Application Configuration
                  </button>
                  <button onClick={() => { closeAll(); navigate('/users') }}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all text-sm cursor-pointer">
                    <span className="material-symbols-outlined text-base">manage_accounts</span>User Management
                  </button>
                  <button onClick={() => { closeAll(); navigate('/gst?tab=rules') }}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all text-sm cursor-pointer">
                    <span className="material-symbols-outlined text-base">rule_settings</span>GST Rules Engine
                  </button>
                </>
              )}
              <div className="border-t border-outline-variant/15 mt-1 pt-1">
                <button onClick={() => { logout(); navigate('/login') }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-error/70 hover:text-error hover:bg-error/5 transition-all text-sm cursor-pointer">
                  <span className="material-symbols-outlined text-base">logout</span>Sign Out
                </button>
              </div>
              <div className="px-3 py-1.5">
                <p className="text-outline text-[10px] text-center">Press ESC to close</p>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── Sidebar ──────────────────────────────────────── */}
      <aside style={{ zIndex: 50 }} className={`
        relative flex flex-col flex-shrink-0 h-screen sidebar-base transition-all duration-300
        ${collapsed ? 'w-[68px]' : 'w-[240px]'}
      `}>
        <div className={`flex items-center gap-3 px-5 py-5 ${collapsed ? 'justify-center' : ''}`}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-tertiary flex items-center justify-center flex-shrink-0 shadow-sm">
            <span className="material-symbols-outlined text-on-primary text-sm" style={{ fontVariationSettings:"'FILL' 1" }}>hub</span>
          </div>
          {!collapsed && (
            <div className="animate-fade-in overflow-hidden">
              <p className="font-headline font-black text-sm gradient-text leading-tight tracking-tight">Amaira ERP</p>
              <p className="text-on-surface-variant text-[9px] uppercase tracking-widest opacity-60">Premium v2.1</p>
            </div>
          )}
        </div>

        {!collapsed && activeBranch && (
          <div className="px-3 pb-3">
            <div className="relative">
              <button onClick={() => setBranchOpen(!branchOpen)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-surface-container border border-outline-variant/15 hover:border-primary/30 transition-all text-left cursor-pointer">
                <div>
                  <p className="text-on-surface text-xs font-semibold leading-tight">{activeBranch.name}</p>
                  <p className="text-on-surface-variant text-[10px] mt-0.5">{activeBranch.permission}</p>
                </div>
                <span className="material-symbols-outlined text-outline text-sm"
                      style={{ transform: branchOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
                  expand_more
                </span>
              </button>
              {branchOpen && branches.length > 1 && (
                <div className="absolute top-full left-0 right-0 mt-1 z-[110] glass-card shadow-glass overflow-hidden">
                  {branches.map(b => (
                    <button key={b.id} onClick={() => { setActiveBranch(b); setBranchOpen(false) }}
                      className={`w-full text-left px-3 py-2 text-xs hover:bg-surface-container transition-colors cursor-pointer
                        ${activeBranch.id === b.id ? 'text-primary' : 'text-on-surface-variant'}`}>
                      {b.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
          {!collapsed && <p className="section-label px-3 mb-2 mt-1">Navigation</p>}
          {visible.map(({ to, icon, label }) => (
            <NavLink key={to} to={to} title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `nav-item ${isActive ? 'nav-item-active' : ''} ${collapsed ? 'justify-center px-0' : ''}`
              }
              onClick={closeAll}
            >
              <span className="material-symbols-outlined">{icon}</span>
              {!collapsed && <span className="animate-fade-in">{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/5 p-3 space-y-2">
          {!collapsed && user && (
            <button onClick={() => { closeAll(); navigate('/my-profile') }}
              className="w-full flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-surface-container transition-all text-left cursor-pointer">
              <div className="w-8 h-8 rounded-full flex-shrink-0 bg-gradient-to-br from-primary/20 to-tertiary/15 border border-primary/20 flex items-center justify-center">
                <span className="text-primary text-xs font-bold">{initials}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-on-surface text-xs font-semibold truncate">{user.firstName} {user.lastName}</p>
                <p className="text-on-surface-variant text-[9px] uppercase tracking-wider">{user.role}</p>
              </div>
              <span className="material-symbols-outlined text-outline text-sm">chevron_right</span>
            </button>
          )}
          <button onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all text-xs cursor-pointer">
            <span className="material-symbols-outlined text-sm">{collapsed ? 'chevron_right' : 'chevron_left'}</span>
            {!collapsed && 'Collapse'}
          </button>
        </div>
      </aside>

      {/* ── Main area ──────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative z-10">
        <header className="topbar flex-shrink-0 flex items-center justify-between px-6 h-[56px]">
          <div className="flex items-center gap-2 text-sm">
            <span className="gradient-text font-headline font-bold text-sm">Amaira ERP</span>
            {activeBranch && (
              <>
                <span className="text-outline text-xs mx-1">›</span>
                <span className="text-on-surface-variant text-xs">{activeBranch.name}</span>
              </>
            )}
            {role && (
              <>
                <span className="text-outline text-xs mx-1">›</span>
                <span className="text-primary/70 text-[10px] uppercase tracking-wider font-semibold">{role}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl hover:bg-surface-container transition-colors text-on-surface-variant hover:text-on-surface cursor-pointer">
              <span className="material-symbols-outlined text-base">{darkMode ? 'light_mode' : 'dark_mode'}</span>
            </button>

            {/* Notifications bell */}
            <button
              onClick={() => { closeAll(); setShowNotif(!showNotif) }}
              className={`relative p-2 rounded-xl hover:bg-surface-container transition-colors cursor-pointer
                ${showNotif ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
              title={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''} · ESC to close`}
            >
              <span className="material-symbols-outlined text-base">notifications</span>
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-primary rounded-full text-[9px] font-bold text-on-primary flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Profile avatar */}
            <button
              onClick={() => { closeAll(); setShowProfile(!showProfile) }}
              className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all border-2 cursor-pointer
                ${showProfile
                  ? 'border-primary bg-primary/10'
                  : 'border-outline-variant/20 bg-gradient-to-br from-primary/15 to-tertiary/10 hover:border-primary/30'}`}
              title="Account · ESC to close"
            >
              <span className="text-primary text-xs font-bold">{initials}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-6" onClick={closeAll.bind(null)}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
