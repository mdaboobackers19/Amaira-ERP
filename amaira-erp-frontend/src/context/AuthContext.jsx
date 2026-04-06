// ✅ FIXED: AuthContext.jsx
// Root causes fixed:
//   1. Logout didn't invalidate session → back button re-showed dashboard
//      Fix: Force replace navigation + cache headers via meta tag + sessionStorage sentinel
//   2. No token validation on restore → expired tokens kept user "logged in"
//      Fix: Verify token freshness on mount via GET /auth/me
//   3. "UI keeps loading" → setLoading(false) wasn't guaranteed in all paths
//      Fix: Always run setLoading(false) in finally block with try/catch
//   4. Race condition between token restore and API calls
//      Fix: Don't start other requests until user is resolved

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { authApi } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user,     setUser]     = useState(null)
  const [branches, setBranches] = useState([])
  const [activeBranch, setActiveBranchState] = useState(null)
  const [loading,  setLoading]  = useState(true)
  const initDone   = useRef(false)

  const setActiveBranch = useCallback((branch) => {
    setActiveBranchState(branch)
    if (branch) {
      localStorage.setItem('activeBranchId',  branch.id)
      localStorage.setItem('activeBranch',    JSON.stringify(branch))
    }
  }, [])

  // ── Login ──────────────────────────────────────────────────
  const login = useCallback(async (email, password) => {
    const res = await authApi.login({ email, password })
    const { token, user: userData } = res.data

    // Clear any stale session flags
    sessionStorage.removeItem('loggedOut')

    localStorage.setItem('token', token)
    localStorage.setItem('user',  JSON.stringify(userData))

    setUser(userData)

    const userBranches = userData.branches || userData.userBranches?.map(ub => ({
      ...ub.branch,
      permission: ub.permission,
      isPrimary:  ub.isPrimary,
    })) || []
    setBranches(userBranches)

    const primary = userBranches.find(b => b.isPrimary) || userBranches[0]
    if (primary) setActiveBranch(primary)

    return userData
  }, [setActiveBranch])

  // ✅ FIX: Logout clears ALL storage + sets sentinel to block back-nav
  const logout = useCallback(() => {
    // Mark as logged out so ProtectedLayout blocks back-button access
    sessionStorage.setItem('loggedOut', '1')

    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('activeBranch')
    localStorage.removeItem('activeBranchId')
    localStorage.removeItem('theme')  // keep preference? keep it: comment out if not desired

    setUser(null)
    setBranches([])
    setActiveBranchState(null)
  }, [])

  // ✅ FIX: On mount, validate token via /auth/me instead of trusting localStorage
  //    This prevents "ghost sessions" where stale/expired token is restored
  useEffect(() => {
    if (initDone.current) return
    initDone.current = true

    const token     = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')

    if (!token || !savedUser) {
      // No credentials — not loading
      setLoading(false)
      return
    }

    // ✅ FIX: Verify token is still valid before trusting it
    authApi.me()
      .then(res => {
        const userData = res.data
        // Rebuild from server response (most up-to-date)
        const userToStore = userData.user || userData
        localStorage.setItem('user', JSON.stringify(userToStore))
        setUser(userToStore)

        const userBranches = userToStore.branches ||
          userToStore.userBranches?.map(ub => ({
            ...ub.branch,
            permission: ub.permission,
            isPrimary:  ub.isPrimary,
          })) || []
        setBranches(userBranches)

        const savedBranch  = localStorage.getItem('activeBranch')
        if (savedBranch) {
          try { setActiveBranchState(JSON.parse(savedBranch)) } catch {}
        } else if (userBranches.length) {
          const primary = userBranches.find(b => b.isPrimary) || userBranches[0]
          setActiveBranchState(primary)
          localStorage.setItem('activeBranchId', primary.id)
          localStorage.setItem('activeBranch',   JSON.stringify(primary))
        }
      })
      .catch(() => {
        // Token invalid/expired — clean up silently
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        localStorage.removeItem('activeBranch')
        localStorage.removeItem('activeBranchId')
        setUser(null)
      })
      .finally(() => {
        // ✅ FIX: Always resolve loading — prevents infinite spinner
        setLoading(false)
      })
  }, [])

  const isOwner     = user?.role === 'OWNER'
  const isCashier   = user?.role === 'CASHIER'
  const isInventory = user?.role === 'INVENTORY'
  const canWrite    = activeBranch?.permission === 'FULL'
  const canRead     = ['FULL', 'VIEW_ONLY'].includes(activeBranch?.permission)

  return (
    <AuthContext.Provider value={{
      user, branches, activeBranch, loading,
      login, logout, setActiveBranch,
      isOwner, isCashier, isInventory,
      canWrite, canRead,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export default AuthContext
