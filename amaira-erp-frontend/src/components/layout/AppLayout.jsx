import { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

const NAV_ITEMS = [
  { to:'/dashboard', icon:'dashboard',       label:'Dashboard',  roles:['OWNER','CASHIER','INVENTORY','WORKER'] },
  { to:'/sales',     icon:'point_of_sale',   label:'Sales',      roles:['OWNER','CASHIER'] },
  { to:'/products',  icon:'inventory_2',     label:'Catalog',    roles:['OWNER'] },
  { to:'/stock',     icon:'warehouse',       label:'Stock',      roles:['OWNER','INVENTORY'] },
  { to:'/transfers', icon:'swap_horiz',      label:'Transfers',  roles:['OWNER','INVENTORY'] },
  { to:'/offers',    icon:'local_offer',     label:'Offers',     roles:['OWNER'] },
  { to:'/expenses',  icon:'receipt_long',    label:'Expenses',   roles:['OWNER'] },
  { to:'/reports',   icon:'bar_chart_4_bars',label:'Reports',    roles:['OWNER'] },
  { to:'/gst',       icon:'account_balance', label:'GST',        roles:['OWNER'] },
  { to:'/users',     icon:'manage_accounts', label:'Users',      roles:['OWNER'] },
]

export default function AppLayout() {
  const { user, branches, activeBranch, setActiveBranch, logout } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [branchOpen, setBranchOpen] = useState(false)
  const navigate = useNavigate()

  const role    = user?.role || ''
  const visible = NAV_ITEMS.filter(n => n.roles.includes(role))

  return (
    <div className="flex h-screen overflow-hidden bg-surface-dim relative">
      <div className="bg-orbs" />

      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside style={{ zIndex:50 }} className={`
        relative flex flex-col flex-shrink-0 h-screen
        sidebar-base transition-all duration-300
        ${collapsed ? 'w-[68px]' : 'w-[240px]'}
      `}>
        {/* Logo */}
        <div className={`flex items-center gap-3 px-5 py-5 ${collapsed ? 'justify-center' : ''}`}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-on-primary text-sm" style={{fontVariationSettings:"'FILL' 1"}}>hub</span>
          </div>
          {!collapsed && (
            <div className="animate-fade-in overflow-hidden">
              <p className="font-headline font-black text-sm gradient-text-cyan leading-tight tracking-tight">Amaira ERP</p>
              <p className="text-on-surface-variant text-[9px] uppercase tracking-widest opacity-60">Premium v2.0</p>
            </div>
          )}
        </div>

        {/* Branch selector */}
        {!collapsed && activeBranch && (
          <div className="px-3 pb-3">
            <div className="relative">
              <button onClick={() => setBranchOpen(!branchOpen)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl
                           bg-surface-container border border-outline-variant/15
                           hover:border-primary/30 transition-all text-left">
                <div>
                  <p className="text-on-surface text-xs font-semibold leading-tight">{activeBranch.name}</p>
                  <p className="text-on-surface-variant text-[10px] mt-0.5">{activeBranch.permission}</p>
                </div>
                <span className="material-symbols-outlined text-on-surface-variant text-sm"
                      style={{transition:'transform .2s', transform:branchOpen?'rotate(180deg)':'none'}}>
                  expand_more
                </span>
              </button>
              {branchOpen && branches.length > 1 && (
                <div className="absolute top-full left-0 right-0 mt-1 z-50 glass-card shadow-glass overflow-hidden">
                  {branches.map(b => (
                    <button key={b.id} onClick={() => { setActiveBranch(b); setBranchOpen(false) }}
                      className={`w-full text-left px-3 py-2 text-xs hover:bg-white/5 transition-colors
                        ${activeBranch.id===b.id ? 'text-primary' : 'text-on-surface-variant'}`}>
                      {b.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
          {!collapsed && <p className="section-label px-3 mb-2 mt-1">Navigation</p>}
          {visible.map(({ to, icon, label }) => (
            <NavLink key={to} to={to} title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `nav-item ${isActive ? 'nav-item-active' : ''} ${collapsed ? 'justify-center px-0' : ''}`
              }>
              <span className="material-symbols-outlined">{icon}</span>
              {!collapsed && <span className="animate-fade-in">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Bottom */}
        <div className="border-t border-white/5 p-3 space-y-2">
          {!collapsed && user && (
            <div className="flex items-center gap-2.5 px-2 py-2 rounded-xl bg-surface-container animate-fade-in">
              <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center
                              bg-gradient-to-br from-primary/30 to-secondary/30 border border-primary/20">
                <span className="text-primary text-xs font-bold">{user.firstName?.[0]}{user.lastName?.[0]}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-on-surface text-xs font-semibold truncate">{user.firstName} {user.lastName}</p>
                <p className="text-on-surface-variant text-[9px] uppercase tracking-wider">{user.role}</p>
              </div>
              <button onClick={() => { logout(); navigate('/login') }}
                className="text-on-surface-variant hover:text-error transition-colors p-1" title="Logout">
                <span className="material-symbols-outlined text-sm">logout</span>
              </button>
            </div>
          )}
          <button onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl
                       hover:bg-white/5 text-on-surface-variant hover:text-on-surface transition-all text-xs">
            <span className="material-symbols-outlined text-sm">{collapsed ? 'chevron_right' : 'chevron_left'}</span>
            {!collapsed && 'Collapse'}
          </button>
        </div>
      </aside>

      {/* ── Main area ────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative z-10">
        {/* Topbar */}
        <header className="topbar flex-shrink-0 flex items-center justify-between px-6 h-[56px]">
          <div className="flex items-center gap-2 text-sm">
            <span className="gradient-text font-headline font-bold text-sm">Amaira ERP</span>
            <span className="text-outline text-xs mx-1">›</span>
            <span className="text-on-surface-variant text-xs">{activeBranch?.name || 'No Branch'}</span>
            {role && (
              <>
                <span className="text-outline text-xs mx-1">›</span>
                <span className="text-primary/70 text-[10px] uppercase tracking-wider font-semibold">{role}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button className="relative p-2 rounded-xl hover:bg-white/5 transition-colors text-on-surface-variant hover:text-on-surface">
              <span className="material-symbols-outlined text-base">notifications</span>
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-primary rounded-full animate-pulse-soft" />
            </button>
            <button className="p-2 rounded-xl hover:bg-white/5 transition-colors text-on-surface-variant hover:text-on-surface">
              <span className="material-symbols-outlined text-base">settings</span>
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
