import { useState, useEffect } from 'react'
import { transferApi, variantApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { ArrowLeftRight, Plus, CheckCircle } from 'lucide-react'
import toast from 'react-hot-toast'

export default function TransfersPage() {
  const { isOwner, branches, activeBranch } = useAuth()
  const [tab,      setTab]      = useState('create')
  const [variants, setVariants] = useState([])
  const [form,     setForm]     = useState({ variantId: '', quantity: '', toBranchId: '' })
  const [approveId,setApproveId]= useState('')
  const [loading,  setLoading]  = useState(false)

  // Always load variants on mount
  useEffect(() => {
    variantApi.getAll()
      .then(r => setVariants(r.data))
      .catch(() => toast.error('Failed to load variants'))
  }, [])

  const handleCreate = async () => {
    if (!form.variantId || !form.quantity || !form.toBranchId) {
      toast.error('All fields required'); return
    }
    setLoading(true)
    try {
      await transferApi.create({ ...form, quantity: Number(form.quantity) })
      toast.success('Transfer created')
      setForm({ variantId: '', quantity: '', toBranchId: '' })
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  const handleApprove = async () => {
    if (!approveId.trim()) { toast.error('Enter transfer ID'); return }
    setLoading(true)
    try {
      await transferApi.approve({ transferId: approveId })
      toast.success('Transfer approved')
      setApproveId('')
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  const otherBranches = branches.filter(b => b.id !== activeBranch?.id)

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="page-title">Stock Transfers</h1>
        <p className="page-subtitle">Move inventory between branches</p>
      </div>

      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {['create', ...(isOwner ? ['approve'] : [])].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-all
              ${tab === t ? 'bg-primary/15 text-primary-dim border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            {t === 'create' ? 'Create Transfer' : 'Approve Transfer'}
          </button>
        ))}
      </div>

      {tab === 'create' && (
        <div className="card max-w-lg">
          <div className="card-header flex items-center gap-2">
            <ArrowLeftRight size={15} className="text-primary" />
            <h3 className="text-on-surface font-medium text-sm">New Transfer</h3>
          </div>
          <div className="card-body space-y-4">
            <div>
              <label className="label">From Branch</label>
              <div className="input-field opacity-60 cursor-not-allowed">{activeBranch?.name || 'Current branch'}</div>
            </div>
            <div>
              <label className="label">To Branch</label>
              {otherBranches.length === 0
                ? <p className="text-outline text-xs py-2">No other branches available in your account</p>
                : (
                <select className="select-field" value={form.toBranchId}
                  onChange={e => setForm(p => ({ ...p, toBranchId: e.target.value }))}>
                  <option value="">Select destination branch...</option>
                  {otherBranches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              )}
            </div>
            <div>
              <label className="label">Product Variant</label>
              {variants.length === 0
                ? <p className="text-outline text-xs py-2">Loading variants...</p>
                : (
                <select className="select-field" value={form.variantId}
                  onChange={e => setForm(p => ({ ...p, variantId: e.target.value }))}>
                  <option value="">Select variant...</option>
                  {variants.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.product?.name} — {v.size} / {v.color}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="label">Quantity</label>
              <input type="number" min={1} className="input-field" placeholder="Enter quantity"
                value={form.quantity}
                onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))} />
            </div>
            <button onClick={handleCreate} disabled={loading} className="btn-primary w-full justify-center py-2.5">
              <Plus size={14} />
              {loading ? 'Creating...' : 'Create Transfer'}
            </button>
          </div>
        </div>
      )}

      {tab === 'approve' && isOwner && (
        <div className="card max-w-lg">
          <div className="card-header flex items-center gap-2">
            <CheckCircle size={15} className="text-emerald-400" />
            <h3 className="text-on-surface font-medium text-sm">Approve Transfer</h3>
          </div>
          <div className="card-body space-y-4">
            <div>
              <label className="label">Transfer ID</label>
              <input className="input-field font-mono" placeholder="Paste transfer UUID..."
                value={approveId} onChange={e => setApproveId(e.target.value)} />
            </div>
            <button onClick={handleApprove} disabled={loading} className="btn-primary w-full justify-center py-2.5">
              <CheckCircle size={14} />
              {loading ? 'Approving...' : 'Approve Transfer'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
