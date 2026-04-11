// ✅ FIXED: OffersPage.jsx
//
// Bugs removed in this version:
//   BUG-1  Dead code block from old Promise.allSettled pattern left inside
//          the component body — included a stray `setLoading(false)`, a hanging
//          `}, [])` dependency array, a `useEffect(() => { loadAll() }, [loadAll])`
//          and a lone closing brace `}` — all sitting between useState declarations
//          and handleSubmit. This caused "Unexpected token" at parse time, preventing
//          the entire module from loading.
//          FIX: Entire dead-code block (lines 86–114 in original) deleted.
//
//   BUG-2  handleToggle and handleDelete called `setOffers(...)` which doesn't
//          exist — state is owned by useApiCache. Optimistic updates must go
//          through updateInCache / removeFromCache.
//          FIX: Replaced setOffers calls with updateInCache / removeFromCache.
//
//   BUG-3  handleToggle rollback logic was inverted — it re-toggled using the
//          stale `offers` closure rather than the server's source of truth.
//          FIX: rollback now calls refreshOffers() (same as handleDelete) to
//          re-sync from server.

import { useState, useCallback } from 'react'
import { offerApi, categoryApi, variantApi } from '../../services/api'
import {
  useApiCache,
  prependToCache,
  updateInCache,
  removeFromCache,
} from '../../hooks/useApiCache'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const OFFER_TYPES = [
  { value: 'BILL_LEVEL',     label: 'Bill Level',    desc: 'Applied to entire bill' },
  { value: 'PRODUCT_LEVEL',  label: 'Product Level', desc: 'Applied to specific product' },
  { value: 'CATEGORY_LEVEL', label: 'Category Level',desc: 'Applied to a category' },
  { value: 'VARIANT_LEVEL',  label: 'Variant Level', desc: 'Applied to specific variant/SKU' },
]

const DISCOUNT_TYPES = [
  { value: 'PERCENTAGE', label: 'Percentage (%)' },
  { value: 'FLAT',       label: 'Flat Amount (₹)' },
]

const EMPTY_FORM = {
  name: '', description: '', type: 'BILL_LEVEL', discountType: 'PERCENTAGE',
  value: '', startDate: '', endDate: '',
  productId: '', categoryId: '', variantId: '',
}

// Safe date formatter — won't crash on null / invalid dates
const safeFormat = (dateStr, fmt) => {
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '—'
    return format(d, fmt)
  } catch { return '—' }
}

// Skeleton loader for table rows while data loads
function TableSkeleton({ rows = 4 }) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i}>
          {[1,2,3,4,5,6,7,8].map(j => (
            <td key={j} className="px-3 py-3">
              <div
                className="h-4 bg-surface-container rounded animate-pulse"
                style={{ width: `${60 + (j * 7 % 30)}%` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

export default function OffersPage() {
  // ── Data — all cached for instant back-navigation ──────────
  const {
    data: rawOffers,
    loading: offersLoading,
    error,
    refresh: refreshOffers,
  } = useApiCache(
    'offers',
    () => offerApi.getAll().then(r => (Array.isArray(r?.data) ? r.data : [])),
    { ttl: 2 * 60_000 },
  )

  const { data: rawCategories } = useApiCache(
    'categories',
    () => categoryApi.getProductTypes().then(r => r?.data || []),
    { ttl: 10 * 60_000 },
  )

  const { data: rawVariants } = useApiCache(
    'variants',
    () => variantApi.getAll().then(r => r?.data || []),
    { ttl: 5 * 60_000 },
  )

  const offers     = Array.isArray(rawOffers)     ? rawOffers     : []
  const categories = Array.isArray(rawCategories) ? rawCategories : []
  const variants   = Array.isArray(rawVariants)   ? rawVariants   : []

  // Extract unique products from variants
  const products = Array.isArray(rawVariants)
    ? [...new Map(
        rawVariants
          .filter(v => v.product)
          .map(v => [v.product.id, v.product])
      ).values()]
    : []

  const loading = offersLoading && offers.length === 0
  const loadAll = refreshOffers   // alias used in JSX

  // ── UI state ────────────────────────────────────────────────
  const [showForm,   setShowForm]   = useState(false)
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [showHelp,   setShowHelp]   = useState(false)
  const [togglingId, setTogglingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  // ── Handlers ────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (!form.name.trim())  { toast.error('Offer name is required');  return }
    if (!form.value)        { toast.error('Discount value is required'); return }
    if (!form.startDate)    { toast.error('Start date is required');  return }
    if (!form.endDate)      { toast.error('End date is required');    return }
    if (new Date(form.startDate) >= new Date(form.endDate)) {
      toast.error('End date must be after start date'); return
    }
    if (form.type === 'PRODUCT_LEVEL'  && !form.productId)  { toast.error('Select a product');  return }
    if (form.type === 'CATEGORY_LEVEL' && !form.categoryId) { toast.error('Select a category'); return }
    if (form.type === 'VARIANT_LEVEL'  && !form.variantId)  { toast.error('Select a variant');  return }

    setSubmitting(true)
    try {
      const res = await offerApi.create({
        ...form,
        value:      Number(form.value),
        productId:  form.productId  || undefined,
        categoryId: form.categoryId || undefined,
        variantId:  form.variantId  || undefined,
      })
      const newOffer = res?.data?.offer || res?.data
      if (newOffer) prependToCache('offers', newOffer)
      toast.success('Offer created!')
      setShowForm(false)
      setForm(EMPTY_FORM)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to create offer')
    } finally {
      setSubmitting(false)
    }
  }

  // BUG-2 FIX: optimistic update via updateInCache, not missing setOffers
  const handleToggle = async (id) => {
    setTogglingId(id)

    // Optimistic update — flip isActive immediately
    const current = offers.find(o => o.id === id)
    if (current) {
      updateInCache('offers', id, { ...current, isActive: !current.isActive })
    }

    try {
      const res = await offerApi.toggle(id)
      // Sync with server's authoritative response
      if (res?.data?.offer) updateInCache('offers', id, res.data.offer)
    } catch (e) {
      // BUG-3 FIX: rollback by re-fetching from server (was using stale closure)
      refreshOffers()
      toast.error(e.response?.data?.message || 'Failed to update offer')
    } finally {
      setTogglingId(null)
    }
  }

  // BUG-2 FIX: optimistic removal via removeFromCache, not missing setOffers
  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete offer "${name}"?`)) return
    setDeletingId(id)

    // Optimistic removal
    removeFromCache('offers', id)

    try {
      await offerApi.delete(id)
      toast.success('Offer deleted')
    } catch (e) {
      // Rollback by re-fetching
      refreshOffers()
      toast.error(e.response?.data?.message || 'Failed to delete offer')
    } finally {
      setDeletingId(null)
    }
  }

  // ── Render ──────────────────────────────────────────────────
  return (
    <div className="space-y-5 animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            Offers &amp; Promotions
            <button
              onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">Manage discounts and promotional campaigns</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadAll}
            className="btn-ghost p-2 cursor-pointer"
            title="Refresh"
          >
            <span className="material-symbols-outlined text-sm">refresh</span>
          </button>
          <button
            onClick={() => { setShowForm(!showForm); setForm(EMPTY_FORM) }}
            className="btn-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">
              {showForm ? 'close' : 'add'}
            </span>
            {showForm ? 'Cancel' : 'New Offer'}
          </button>
        </div>
      </div>

      {/* Help panel */}
      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <div className="text-xs text-on-surface-variant space-y-1">
              <p><strong className="text-on-surface">Bill Level</strong> — discount on total bill</p>
              <p><strong className="text-on-surface">Product Level</strong> — discount on a specific product</p>
              <p><strong className="text-on-surface">Category Level</strong> — discount on entire category</p>
              <p><strong className="text-on-surface">Variant Level</strong> — discount on specific variant/SKU</p>
              <p className="text-outline">Active offers are automatically applied at checkout.</p>
            </div>
          </div>
        </div>
      )}

      {/* Create form */}
      {showForm && (
        <div className="glass-card p-6 animate-slide-up">
          <h3 className="text-on-surface font-bold text-sm mb-5 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-base">local_offer</span>
            Create New Offer
          </h3>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Name */}
            <div className="lg:col-span-2">
              <label className="label">Offer Name *</label>
              <input
                className="input-field"
                placeholder="e.g. Eid Special 20% Off"
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
              />
            </div>

            {/* Type */}
            <div>
              <label className="label">Offer Type *</label>
              <select
                className="select-field"
                value={form.type}
                onChange={e => setForm(p => ({
                  ...p, type: e.target.value,
                  productId: '', categoryId: '', variantId: '',
                }))}
              >
                {OFFER_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* Discount type */}
            <div>
              <label className="label">Discount Type *</label>
              <select
                className="select-field"
                value={form.discountType}
                onChange={e => setForm(p => ({ ...p, discountType: e.target.value }))}
              >
                {DISCOUNT_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* Discount value */}
            <div>
              <label className="label">Discount Value *</label>
              <input
                type="number"
                min={0}
                className="input-field"
                placeholder={form.discountType === 'PERCENTAGE' ? '0–100' : '₹ amount'}
                value={form.value}
                onChange={e => setForm(p => ({ ...p, value: e.target.value }))}
              />
            </div>

            {/* Dates */}
            <div>
              <label className="label">Start Date *</label>
              <input
                type="date"
                className="input-field"
                value={form.startDate}
                onChange={e => setForm(p => ({ ...p, startDate: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">End Date *</label>
              <input
                type="date"
                className="input-field"
                value={form.endDate}
                onChange={e => setForm(p => ({ ...p, endDate: e.target.value }))}
              />
            </div>

            {/* Conditional target selectors */}
            {form.type === 'PRODUCT_LEVEL' && (
              <div>
                <label className="label">Target Product *</label>
                <select
                  className="select-field"
                  value={form.productId}
                  onChange={e => setForm(p => ({ ...p, productId: e.target.value }))}
                >
                  <option value="">Select product...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
            {form.type === 'CATEGORY_LEVEL' && (
              <div>
                <label className="label">Target Category *</label>
                <select
                  className="select-field"
                  value={form.categoryId}
                  onChange={e => setForm(p => ({ ...p, categoryId: e.target.value }))}
                >
                  <option value="">Select category...</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}
            {form.type === 'VARIANT_LEVEL' && (
              <div>
                <label className="label">Target Variant *</label>
                <select
                  className="select-field"
                  value={form.variantId}
                  onChange={e => setForm(p => ({ ...p, variantId: e.target.value }))}
                >
                  <option value="">Select variant...</option>
                  {variants.map(v => (
                    <option key={v.id} value={v.id}>
                      [{v.barcode}] {v.product?.name} — {v.size}/{v.color}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Description */}
            <div className="lg:col-span-3">
              <label className="label">Description</label>
              <input
                className="input-field"
                placeholder="Short description (optional)"
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex gap-3 mt-5">
            <button
              onClick={() => { setShowForm(false); setForm(EMPTY_FORM) }}
              className="btn-secondary cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="btn-primary cursor-pointer"
            >
              {submitting
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <><span className="material-symbols-outlined text-sm">add</span>Create Offer</>
              }
            </button>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && !loading && (
        <div className="glass-card p-8 text-center space-y-4 border border-error/20">
          <span className="material-symbols-outlined text-5xl text-error/30 block">error</span>
          <div>
            <p className="text-on-surface font-semibold">Failed to Load Offers</p>
            <p className="text-on-surface-variant text-sm mt-1">{error}</p>
          </div>
          <button onClick={loadAll} className="btn-primary mx-auto cursor-pointer">
            <span className="material-symbols-outlined text-sm">refresh</span>
            Try Again
          </button>
        </div>
      )}

      {/* Offers table */}
      {!error && (
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
            <h3 className="font-bold text-on-surface text-sm">
              All Offers
              {!loading && (
                <span className="ml-2 text-outline font-normal">({offers.length})</span>
              )}
            </h3>
            {loading && (
              <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
            )}
          </div>

          {loading ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th><th>Type</th><th>Discount</th><th>Target</th>
                  <th>Period</th><th>Usage</th><th>Status</th><th></th>
                </tr>
              </thead>
              <TableSkeleton />
            </table>

          ) : offers.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <span className="material-symbols-outlined text-5xl text-outline/30 block">
                local_offer
              </span>
              <p className="text-on-surface-variant text-sm">No offers yet</p>
              <button
                onClick={() => setShowForm(true)}
                className="btn-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                Create First Offer
              </button>
            </div>

          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th><th>Type</th><th>Discount</th><th>Target</th>
                  <th>Period</th><th>Usage</th><th>Status</th><th></th>
                </tr>
              </thead>
              <tbody>
                {offers.map(o => {
                  const now        = new Date()
                  const endDate    = o.endDate   ? new Date(o.endDate)   : null
                  const startDate  = o.startDate ? new Date(o.startDate) : null
                  const isExpired  = endDate   && endDate   < now
                  const isUpcoming = startDate && startDate > now

                  const statusLabel = !o.isActive ? 'Inactive'
                    : isExpired  ? 'Expired'
                    : isUpcoming ? 'Upcoming'
                    : 'Active'

                  const statusStyle = !o.isActive || isExpired
                    ? 'bg-red-400/10 text-red-400 border-red-400/20'
                    : isUpcoming
                    ? 'bg-yellow-400/10 text-yellow-400 border-yellow-400/20'
                    : 'bg-emerald-400/10 text-emerald-400 border-emerald-400/20'

                  return (
                    <tr key={o.id} className={deletingId === o.id ? 'opacity-50' : ''}>
                      <td>
                        <p className="text-on-surface text-xs font-semibold">{o.name}</p>
                        {o.description && (
                          <p className="text-outline text-[10px] mt-0.5">{o.description}</p>
                        )}
                      </td>
                      <td>
                        <span className="text-[11px] bg-primary/10 text-primary px-2 py-0.5 rounded-full border border-primary/20">
                          {(o.type || '').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="text-on-surface text-sm font-bold">
                        {o.discountType === 'PERCENTAGE' ? `${o.value}%` : `₹${o.value}`}
                      </td>
                      <td className="text-on-surface-variant text-xs">{o.target || 'All'}</td>
                      <td className="text-outline text-[11px]">
                        {safeFormat(o.startDate, 'dd MMM')} – {safeFormat(o.endDate, 'dd MMM yy')}
                      </td>
                      <td className="text-on-surface-variant text-xs">{o.usageCount ?? 0} uses</td>
                      <td>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${statusStyle}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggle(o.id)}
                            disabled={togglingId === o.id}
                            title={o.isActive ? 'Deactivate' : 'Activate'}
                            className="p-1 rounded text-outline hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {togglingId === o.id
                              ? <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                              : <span className="material-symbols-outlined text-sm">
                                  {o.isActive ? 'toggle_on' : 'toggle_off'}
                                </span>
                            }
                          </button>
                          <button
                            onClick={() => handleDelete(o.id, o.name)}
                            disabled={deletingId === o.id}
                            className="p-1 rounded text-outline hover:text-error transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === o.id
                              ? <div className="w-4 h-4 border-2 border-error/30 border-t-error rounded-full animate-spin" />
                              : <span className="material-symbols-outlined text-sm">delete</span>
                            }
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
