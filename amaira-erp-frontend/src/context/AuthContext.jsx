import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { authApi } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [branches, setBranches] = useState([])
  const [activeBranch, setActiveBranchState] = useState(null)
  const [loading, setLoading] = useState(true)

  const setActiveBranch = useCallback((branch) => {
    setActiveBranchState(branch)
    if (branch) {
      localStorage.setItem('activeBranchId', branch.id)
      localStorage.setItem('activeBranch', JSON.stringify(branch))
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const res = await authApi.login({ email, password })
    const { token, user: userData } = res.data
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(userData))
    setUser(userData)
    const userBranches = userData.branches || []
    setBranches(userBranches)
    // Auto-select primary branch
    const primary = userBranches.find(b => b.isPrimary) || userBranches[0]
    if (primary) setActiveBranch(primary)
    return userData
  }, [setActiveBranch])

  const logout = useCallback(() => {
    localStorage.clear()
    setUser(null)
    setBranches([])
    setActiveBranchState(null)
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')
    const savedBranch = localStorage.getItem('activeBranch')
    if (token && savedUser) {
      try {
        const u = JSON.parse(savedUser)
        setUser(u)
        setBranches(u.branches || [])
        if (savedBranch) setActiveBranchState(JSON.parse(savedBranch))
        else if (u.branches?.length) {
          const primary = u.branches.find(b => b.isPrimary) || u.branches[0]
          setActiveBranchState(primary)
          localStorage.setItem('activeBranchId', primary.id)
          localStorage.setItem('activeBranch', JSON.stringify(primary))
        }
      } catch {
        localStorage.clear()
      }
    }
    setLoading(false)
  }, [])

  const isOwner = user?.role === 'OWNER'
  const isCashier = user?.role === 'CASHIER'
  const isInventory = user?.role === 'INVENTORY'
  const canWrite = activeBranch?.permission === 'FULL'
  const canRead = ['FULL', 'VIEW_ONLY'].includes(activeBranch?.permission)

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

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
