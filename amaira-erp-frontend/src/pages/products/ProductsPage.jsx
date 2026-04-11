import { useState, useMemo, useCallback } from 'react'
import { brandApi, categoryApi, productApi, variantApi } from '../../services/api'
import { useApiCache, invalidateCache } from '../../hooks/useApiCache'
import { useDebounce } from '../../hooks/useDebounce'
import { SkeletonTable } from '../../components/ui/Skeleton'
import toast from 'react-hot-toast'
import Modal from '../../components/ui/Modal'

const TABS = ['Brands', 'Categories', 'Products', 'Variants']

// ── Help text ──────────────────────────────────────────────
const TAB_HELP = {
  Brands:     'Brands represent clothing labels. Each brand has a unique code (e.g. AMA). You cannot delete a brand if products are linked — reassign first.',
  Categories: '3-level hierarchy: Main → Sub → Product Type. Products must link to Level 3 only. Cannot delete if children or products exist.',
  Products:   'A product is a style (e.g. "Premium Hijab"). It links Brand + Category. Add variants for each size/color combination.',
  Variants:   'Each variant is one SKU — a specific size/color of a product with its own barcode, cost price, and selling price.',
}

// ── GST rate helper (March 2026) ──────────────────────────
const getGSTRate = (price) => price > 2500 ? 18 : 5

export default function ProductsPage() {
  const [tab,        setTab]        = useState('Brands')
  const [modal,      setModal]      = useState(null)
  const [editTarget, setEditTarget] = useState(null)
  const [selected,   setSelected]   = useState(new Set())
  const [globalQ,    setGlobalQ]    = useState('')
  const [showHelp,   setShowHelp]   = useState(false)

  const debouncedQ = useDebounce(globalQ, 150)

  // ✅ CACHED — instant back-navigation, shared across pages
  const { data: rawBrands,     loading: brandsLoading,     refresh: refreshBrands }     = useApiCache('brands',     () => brandApi.getAll().then(r => r?.data || []),     { ttl: 10 * 60_000 })
  const { data: rawCategories, loading: categoriesLoading, refresh: refreshCategories } = useApiCache('categories', () => categoryApi.getAll().then(r => r?.data || []),  { ttl: 10 * 60_000 })
  const { data: rawProducts,   loading: productsLoading,   refresh: refreshProducts }   = useApiCache('products',   () => productApi.getAll().then(r => r?.data || []),   { ttl: 5 * 60_000 })
  const { data: rawVariants,   loading: variantsLoading,   refresh: refreshVariants }   = useApiCache('variants',   () => variantApi.getAll().then(r => r?.data || []),   { ttl: 5 * 60_000 })

  const brands     = useMemo(() => Array.isArray(rawBrands)     ? rawBrands     : [], [rawBrands])
  const categories = useMemo(() => Array.isArray(rawCategories) ? rawCategories : [], [rawCategories])
  const products   = useMemo(() => Array.isArray(rawProducts)   ? rawProducts   : [], [rawProducts])
  const variants   = useMemo(() => Array.isArray(rawVariants)   ? rawVariants   : [], [rawVariants])

  const loading = tab === 'Brands'     ? (brandsLoading     && brands.length     === 0)
               : tab === 'Categories'  ? (categoriesLoading && categories.length === 0)
               : tab === 'Products'    ? (productsLoading   && products.length   === 0)
               : (variantsLoading && variants.length === 0)

  const fetchTabData = useCallback(() => {
    if (tab === 'Brands')     { invalidateCache('brands');     refreshBrands() }
    if (tab === 'Categories') { invalidateCache('categories'); refreshCategories() }
    if (tab === 'Products')   { invalidateCache('products');   refreshProducts() }
    if (tab === 'Variants')   { invalidateCache('variants');   refreshVariants() }
  }, [tab, refreshBrands, refreshCategories, refreshProducts, refreshVariants])

  // ── Global search filter (debounced) ────────────────────
  const filterRows = useCallback((rows) => {
    if (!debouncedQ.trim()) return rows
    const q = debouncedQ.toLowerCase()
    return rows.filter(row => JSON.stringify(row).toLowerCase().includes(q))
  }, [debouncedQ])

  // ── Selection helpers ────────────────────────────────────
  const currentRows = tab === 'Brands' ? brands
    : tab === 'Categories' ? categories
    : tab === 'Products'   ? products
    : variants

  const filteredRows = filterRows(currentRows)

  const toggleSelect  = (id) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const selectAll     = () => setSelected(new Set(filteredRows.map(r => r.id)))
  const clearSelected = () => setSelected(new Set())
  const isSelected    = (id) => selected.has(id)
  const allSelected   = filteredRows.length > 0 && filteredRows.every(r => selected.has(r.id))

  // ── Delete single ────────────────────────────────────────
  const handleDelete = async (id) => {
    if (!window.confirm('Delete this item? This cannot be undone.')) return
    try {
      if (tab === 'Brands')     await brandApi.delete(id)
      if (tab === 'Categories') await categoryApi.delete(id)
      if (tab === 'Products')   await productApi.delete(id)
      if (tab === 'Variants')   await variantApi.delete(id)
      toast.success('Deleted')
      fetchTabData()
    } catch (e) { toast.error(e.response?.data?.message || 'Delete failed') }
  }

  // ── Bulk delete ──────────────────────────────────────────
  const handleBulkDelete = async () => {
    if (!selected.size) return
    if (!window.confirm(`Delete ${selected.size} selected item(s)? This cannot be undone.`)) return
    const ids = [...selected]
    try {
      if (tab === 'Brands')     await brandApi.bulkDelete(ids)
      if (tab === 'Categories') await categoryApi.bulkDelete(ids)
      if (tab === 'Products')   await productApi.bulkDelete ? productApi.bulkDelete(ids) : Promise.reject({ response: { data: { message: 'Bulk delete not implemented for products yet' } } })
      if (tab === 'Variants')   await variantApi.bulkDelete(ids)
      toast.success(`${ids.length} item(s) deleted`)
      clearSelected()
      fetchTabData()
    } catch (e) { toast.error(e.response?.data?.message || 'Bulk delete failed') }
  }

  // ── Edit modal opener ────────────────────────────────────
  const openEdit = (item) => {
    setEditTarget(item)
    if (tab === 'Brands')     setModal('editBrand')
    if (tab === 'Categories') setModal('editCategory')
    if (tab === 'Products')   setModal('editProduct')
    if (tab === 'Variants')   setModal('editVariant')
  }

  const modalTitle = tab.slice(0, -1)

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── Header ─── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            Catalog
            <button onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">Manage brands, categories, products & variants</p>
        </div>
        <button onClick={() => { setEditTarget(null); setModal(tab === 'Brands' ? 'brand' : tab === 'Categories' ? 'category' : tab === 'Products' ? 'product' : 'variant') }}
          className="btn-primary">
          <span className="material-symbols-outlined text-sm">add</span>
          Add {modalTitle}
        </button>
      </div>

      {/* ── Help ─── */}
      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <div>
              <p className="text-on-surface text-sm font-semibold mb-1">{tab}</p>
              <p className="text-on-surface-variant text-xs leading-relaxed">{TAB_HELP[tab]}</p>
              <p className="text-outline text-xs mt-2">💡 Use the pencil icon to edit a row. Checkbox + Delete for bulk delete.</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Tabs ─── */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all
                ${tab === t ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
              {t}
              <span className={`ml-1.5 text-[10px] ${tab === t ? 'text-primary/70' : 'text-outline'}`}>
                {t === 'Brands' ? brands.length : t === 'Categories' ? categories.length : t === 'Products' ? products.length : variants.length}
              </span>
            </button>
          ))}
        </div>

        {/* ── Global Search ─── */}
        <div className="relative flex-1 max-w-xs">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input className="input-field pl-9 py-2 text-xs" placeholder={`Search ${tab.toLowerCase()}...`}
            value={globalQ} onChange={e => { setGlobalQ(e.target.value); clearSelected() }} />
          {globalQ && (
            <button onClick={() => setGlobalQ('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface text-xs">✕</button>
          )}
        </div>
      </div>

      {/* ── Bulk action bar ─── */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 bg-primary/10 border border-primary/25 rounded-xl animate-slide-up">
          <span className="material-symbols-outlined text-primary text-sm">check_box</span>
          <span className="text-primary text-sm font-semibold">{selected.size} selected</span>
          <button onClick={handleBulkDelete}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-error/10 text-error border border-error/25 hover:bg-error/20 transition-colors text-xs font-medium">
            <span className="material-symbols-outlined text-sm">delete</span>
            Delete Selected
          </button>
          <button onClick={clearSelected}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg hover:bg-white/5 text-on-surface-variant text-xs transition-colors">
            <span className="material-symbols-outlined text-sm">close</span>Clear
          </button>
        </div>
      )}

      {/* ── Table ─── */}
      <div className="glass-card overflow-hidden">
        {loading ? (
          <table className="table"><SkeletonTable cols={5} rows={8} /></table>
        ) : (false) ? (
          <div style={{display:'none'}} />
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <span className="material-symbols-outlined text-5xl text-outline/30 block">inventory_2</span>
            <p className="text-outline text-sm">
              {globalQ ? `No results for "${globalQ}"` : `No ${tab.toLowerCase()} yet`}
            </p>
          </div>
        ) : (
          <>
            {tab === 'Brands' && (
              <BrandsTable rows={filteredRows} selected={selected} allSelected={allSelected}
                onSelectAll={allSelected ? clearSelected : selectAll}
                onSelect={toggleSelect} onEdit={openEdit} onDelete={handleDelete} />
            )}
            {tab === 'Categories' && (
              <CategoriesTable rows={filteredRows} selected={selected} allSelected={allSelected}
                onSelectAll={allSelected ? clearSelected : selectAll}
                onSelect={toggleSelect} onEdit={openEdit} onDelete={handleDelete} />
            )}
            {tab === 'Products' && (
              <ProductsTable rows={filteredRows} selected={selected} allSelected={allSelected}
                onSelectAll={allSelected ? clearSelected : selectAll}
                onSelect={toggleSelect} onEdit={openEdit} onDelete={handleDelete} />
            )}
            {tab === 'Variants' && (
              <VariantsTable rows={filteredRows} selected={selected} allSelected={allSelected}
                onSelectAll={allSelected ? clearSelected : selectAll}
                onSelect={toggleSelect} onEdit={openEdit} onDelete={handleDelete} />
            )}
          </>
        )}
      </div>

      {/* ── Create Modals ─── */}
      {modal === 'brand'    && <BrandModal    onClose={() => setModal(null)} onSave={fetchTabData} />}
      {modal === 'category' && <CategoryModal onClose={() => setModal(null)} onSave={fetchTabData} categories={categories} />}
      {modal === 'product'  && <ProductModal  onClose={() => setModal(null)} onSave={fetchTabData} brands={brands} categories={categories} />}
      {modal === 'variant'  && <VariantModal  onClose={() => setModal(null)} onSave={fetchTabData} brands={brands} categories={categories} />}

      {/* ── Edit Modals ─── */}
      {modal === 'editBrand'    && <EditBrandModal    item={editTarget} onClose={() => { setModal(null); setEditTarget(null) }} onSave={fetchTabData} />}
      {modal === 'editCategory' && <EditCategoryModal item={editTarget} onClose={() => { setModal(null); setEditTarget(null) }} onSave={fetchTabData} />}
      {modal === 'editProduct'  && <EditProductModal  item={editTarget} onClose={() => { setModal(null); setEditTarget(null) }} onSave={fetchTabData} brands={brands} categories={categories} />}
      {modal === 'editVariant'  && <EditVariantModal  item={editTarget} onClose={() => { setModal(null); setEditTarget(null) }} onSave={fetchTabData} products={products} />}
    </div>
  )
}

// ─── TABLE COMPONENTS ─────────────────────────────────────

function SelectCheckbox({ checked, onChange }) {
  return (
    <input type="checkbox" checked={checked} onChange={onChange}
      className="w-3.5 h-3.5 rounded border-outline-variant/40 bg-surface-container accent-primary cursor-pointer" />
  )
}

function RowActions({ onEdit, onDelete }) {
  return (
    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
      <button onClick={onEdit}
        className="p-1.5 rounded-lg hover:bg-primary/10 text-outline hover:text-primary transition-colors"
        title="Edit">
        <span className="material-symbols-outlined text-sm">edit</span>
      </button>
      <button onClick={onDelete}
        className="p-1.5 rounded-lg hover:bg-error/10 text-outline hover:text-error transition-colors"
        title="Delete">
        <span className="material-symbols-outlined text-sm">delete</span>
      </button>
    </div>
  )
}

function BrandsTable({ rows, selected, allSelected, onSelectAll, onSelect, onEdit, onDelete }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="w-8"><SelectCheckbox checked={allSelected} onChange={onSelectAll} /></th>
          <th>Brand Name</th><th>Code</th><th>Products</th><th>Created</th><th className="w-16"></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(b => (
          <tr key={b.id} className={`group ${selected.has(b.id) ? 'bg-primary/5' : ''}`}>
            <td><SelectCheckbox checked={selected.has(b.id)} onChange={() => onSelect(b.id)} /></td>
            <td><span className="text-on-surface text-xs font-semibold">{b.name}</span></td>
            <td><span className="font-mono text-xs badge badge-cyan">{b.brandCode}</span></td>
            <td>
              <span className={`text-xs font-medium ${b._count?.products > 0 ? 'text-primary' : 'text-outline'}`}>
                {b._count?.products ?? '—'}
              </span>
            </td>
            <td className="text-outline text-xs">{new Date(b.createdAt).toLocaleDateString('en-IN')}</td>
            <td><RowActions onEdit={() => onEdit(b)} onDelete={() => onDelete(b.id)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CategoriesTable({ rows, selected, allSelected, onSelectAll, onSelect, onEdit, onDelete }) {
  const levelBadge = (l) => l === 1 ? 'badge-cyan' : l === 2 ? 'badge-blue' : 'badge-green'
  const levelLabel = (l) => l === 1 ? 'Main' : l === 2 ? 'Sub' : 'Product Type'
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="w-8"><SelectCheckbox checked={allSelected} onChange={onSelectAll} /></th>
          <th>Category</th><th>Level</th><th>Parent</th><th>Products</th><th className="w-16"></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(c => (
          <tr key={c.id} className={`group ${selected.has(c.id) ? 'bg-primary/5' : ''}`}>
            <td><SelectCheckbox checked={selected.has(c.id)} onChange={() => onSelect(c.id)} /></td>
            <td>
              <div className="flex items-center gap-1" style={{ paddingLeft: `${(c.level - 1) * 12}px` }}>
                {c.level > 1 && <span className="text-outline text-[10px]">└</span>}
                <span className="text-on-surface text-xs font-medium">{c.name}</span>
              </div>
            </td>
            <td><span className={`badge ${levelBadge(c.level)}`}>{levelLabel(c.level)}</span></td>
            <td className="text-on-surface-variant text-xs">{c.parent?.name || '—'}</td>
            <td className="text-outline text-xs">{c._count?.products ?? 0}</td>
            <td><RowActions onEdit={() => onEdit(c)} onDelete={() => onDelete(c.id)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ProductsTable({ rows, selected, allSelected, onSelectAll, onSelect, onEdit, onDelete }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="w-8"><SelectCheckbox checked={allSelected} onChange={onSelectAll} /></th>
          <th>Product</th><th>Brand</th><th>Category</th><th>HSN</th><th>Variants</th><th className="w-16"></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(p => (
          <tr key={p.id} className={`group ${selected.has(p.id) ? 'bg-primary/5' : ''}`}>
            <td><SelectCheckbox checked={selected.has(p.id)} onChange={() => onSelect(p.id)} /></td>
            <td><span className="text-on-surface text-xs font-semibold">{p.name}</span></td>
            <td>
              <span className="text-on-surface-variant text-xs">
                {p.brand?.name || '—'}
                {p.brand?.brandCode && <span className="ml-1 font-mono text-[10px] text-outline">({p.brand.brandCode})</span>}
              </span>
            </td>
            <td className="text-on-surface-variant text-xs">{p.category?.name || '—'}</td>
            <td><span className="font-mono text-[10px] text-on-surface-variant">{p.hsnCode || '—'}</span></td>
            <td>
              <span className={`text-xs font-medium ${p._count?.variants > 0 ? 'text-primary' : 'text-outline'}`}>
                {p._count?.variants ?? 0}
              </span>
            </td>
            <td><RowActions onEdit={() => onEdit(p)} onDelete={() => onDelete(p.id)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function VariantsTable({ rows, selected, allSelected, onSelectAll, onSelect, onEdit, onDelete }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="w-8"><SelectCheckbox checked={allSelected} onChange={onSelectAll} /></th>
          <th>Product</th><th>Brand</th><th>Size</th><th>Color</th>
          <th>Barcode</th><th>Cost</th><th>Selling</th><th>GST%</th><th>Stock</th><th className="w-16"></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(v => {
          const totalStock = v.branchStocks?.reduce((s, b) => s + b.stockQty, 0) ?? 0
          const gst = getGSTRate(v.sellingPrice)
          return (
            <tr key={v.id} className={`group ${selected.has(v.id) ? 'bg-primary/5' : ''}`}>
              <td><SelectCheckbox checked={selected.has(v.id)} onChange={() => onSelect(v.id)} /></td>
              <td><span className="text-on-surface text-xs font-medium">{v.product?.name || '—'}</span></td>
              <td className="text-on-surface-variant text-xs">{v.product?.brand?.name || '—'}</td>
              <td className="text-on-surface text-xs">{v.size}</td>
              <td>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-full border border-outline-variant/20 flex-shrink-0"
                       style={{ background: v.color?.toLowerCase() }} />
                  <span className="text-on-surface-variant text-xs">{v.color}</span>
                </div>
              </td>
              <td><span className="font-mono text-[10px] text-outline">{v.barcode}</span></td>
              <td className="text-on-surface-variant text-xs">₹{v.costPrice?.toLocaleString('en-IN')}</td>
              <td className="text-primary font-medium text-xs">₹{v.sellingPrice?.toLocaleString('en-IN')}</td>
              <td>
                <span className={`badge ${gst === 18 ? 'badge-orange' : 'badge-cyan'}`}>{gst}%</span>
              </td>
              <td>
                <span className={`text-xs font-semibold ${totalStock > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {totalStock}
                </span>
              </td>
              <td><RowActions onEdit={() => onEdit(v)} onDelete={() => onDelete(v.id)} /></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// ─── CREATE MODALS ────────────────────────────────────────

function Field({ label, value, onChange, placeholder, type = 'text', note }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input type={type} className="input-field" placeholder={placeholder} value={value}
        onChange={e => onChange(e.target.value)} />
      {note && <p className="text-outline text-[10px] mt-0.5">{note}</p>}
    </div>
  )
}

function BrandModal({ onClose, onSave }) {
  const [form, setForm] = useState({ name: '', brandCode: '' })
  const [loading, setLoading] = useState(false)
  const submit = async () => {
    if (!form.name || !form.brandCode) { toast.error('All fields required'); return }
    setLoading(true)
    try { await brandApi.create(form); toast.success('Brand created!'); onSave(); onClose() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }
  return (
    <Modal title="New Brand" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Brand Name" value={form.name} onChange={v => setForm(p => ({ ...p, name: v }))} placeholder="e.g. Amaira" />
        <Field label="Brand Code" value={form.brandCode} onChange={v => setForm(p => ({ ...p, brandCode: v.toUpperCase() }))} placeholder="e.g. AMA" note="Short unique code, max 5 chars" />
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Create Brand" />
      </div>
    </Modal>
  )
}

function EditBrandModal({ item, onClose, onSave }) {
  const [form, setForm] = useState({ name: item?.name || '', brandCode: item?.brandCode || '' })
  const [loading, setLoading] = useState(false)
  const submit = async () => {
    setLoading(true)
    try { await brandApi.update(item.id, form); toast.success('Brand updated!'); onSave(); onClose() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }
  return (
    <Modal title="Edit Brand" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Brand Name" value={form.name} onChange={v => setForm(p => ({ ...p, name: v }))} placeholder="Brand name" />
        <Field label="Brand Code" value={form.brandCode} onChange={v => setForm(p => ({ ...p, brandCode: v.toUpperCase() }))} placeholder="AMA" />
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Save Changes" />
      </div>
    </Modal>
  )
}

function CategoryModal({ onClose, onSave, categories }) {
  const [form, setForm] = useState({ name: '', level: '1', parentId: '' })
  const [loading, setLoading] = useState(false)
  const parentCandidates = categories.filter(c => c.level === Number(form.level) - 1)
  const submit = async () => {
    if (!form.name) { toast.error('Name required'); return }
    if (Number(form.level) > 1 && !form.parentId) { toast.error('Select parent'); return }
    setLoading(true)
    try {
      await categoryApi.create({ name: form.name, level: Number(form.level), parentId: form.parentId || undefined })
      toast.success('Category created!'); onSave(); onClose()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }
  return (
    <Modal title="New Category" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Category Name" value={form.name} onChange={v => setForm(p => ({ ...p, name: v }))} placeholder="e.g. Hijab" />
        <div>
          <label className="label">Level</label>
          <select className="select-field" value={form.level}
            onChange={e => setForm(p => ({ ...p, level: e.target.value, parentId: '' }))}>
            <option value="1">Level 1 — Main Category</option>
            <option value="2">Level 2 — Sub Category</option>
            <option value="3">Level 3 — Product Type</option>
          </select>
        </div>
        {Number(form.level) > 1 && (
          <div>
            <label className="label">Parent Category</label>
            {parentCandidates.length === 0
              ? <p className="text-error text-xs">No Level {Number(form.level) - 1} categories. Create one first.</p>
              : <select className="select-field" value={form.parentId}
                  onChange={e => setForm(p => ({ ...p, parentId: e.target.value }))}>
                  <option value="">Select parent...</option>
                  {parentCandidates.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            }
          </div>
        )}
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Create Category" />
      </div>
    </Modal>
  )
}

function EditCategoryModal({ item, onClose, onSave }) {
  const [form, setForm] = useState({ name: item?.name || '' })
  const [loading, setLoading] = useState(false)
  const submit = async () => {
    setLoading(true)
    try { await categoryApi.update(item.id, form); toast.success('Category updated!'); onSave(); onClose() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }
  return (
    <Modal title="Edit Category" onClose={onClose}>
      <div className="space-y-4">
        <div className="px-3 py-2 bg-surface-container rounded-lg text-xs text-on-surface-variant">
          Level {item?.level} · Parent: {item?.parent?.name || 'None'}
        </div>
        <Field label="Category Name" value={form.name} onChange={v => setForm({ name: v })} placeholder="Category name" />
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Save Changes" />
      </div>
    </Modal>
  )
}

function ProductModal({ onClose, onSave, brands, categories }) {
  const [form, setForm] = useState({ name: '', brandId: '', categoryId: '', hsnCode: '' })
  const [loading, setLoading] = useState(false)
  const lvl3 = categories.filter(c => c.level === 3)
  const submit = async () => {
    if (!form.name || !form.brandId || !form.categoryId) { toast.error('Name, brand, and product type required'); return }
    setLoading(true)
    try { await productApi.create(form); toast.success('Product created!'); onSave(); onClose() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }
  return (
    <Modal title="New Product" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Product Name *" value={form.name} onChange={v => setForm(p => ({ ...p, name: v }))} placeholder="e.g. Premium Hijab" />
        <div>
          <label className="label">Brand *</label>
          <select className="select-field" value={form.brandId} onChange={e => setForm(p => ({ ...p, brandId: e.target.value }))}>
            <option value="">Select brand...</option>
            {brands.map(b => <option key={b.id} value={b.id}>{b.name} ({b.brandCode})</option>)}
          </select>
        </div>
        <div>
          <label className="label">Product Type * (Level 3 only)</label>
          {lvl3.length === 0
            ? <p className="text-error text-xs py-2">No Level 3 categories. Create one in Categories tab.</p>
            : <select className="select-field" value={form.categoryId} onChange={e => setForm(p => ({ ...p, categoryId: e.target.value }))}>
                <option value="">Select product type...</option>
                {lvl3.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
          }
        </div>
        <Field label="HSN Code" value={form.hsnCode} onChange={v => setForm(p => ({ ...p, hsnCode: v }))} placeholder="e.g. 62046990" note="Optional — for GST filing" />
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Create Product" />
      </div>
    </Modal>
  )
}

function EditProductModal({ item, onClose, onSave, brands, categories }) {
  const [form, setForm] = useState({ name: item?.name || '', brandId: item?.brandId || '', categoryId: item?.categoryId || '', hsnCode: item?.hsnCode || '' })
  const [loading, setLoading] = useState(false)
  const lvl3 = categories.filter(c => c.level === 3)
  const submit = async () => {
    setLoading(true)
    try { await productApi.update(item.id, form); toast.success('Product updated!'); onSave(); onClose() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }
  return (
    <Modal title="Edit Product" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Product Name" value={form.name} onChange={v => setForm(p => ({ ...p, name: v }))} placeholder="Product name" />
        <div>
          <label className="label">Brand</label>
          <select className="select-field" value={form.brandId} onChange={e => setForm(p => ({ ...p, brandId: e.target.value }))}>
            {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Product Type</label>
          <select className="select-field" value={form.categoryId} onChange={e => setForm(p => ({ ...p, categoryId: e.target.value }))}>
            {lvl3.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <Field label="HSN Code" value={form.hsnCode} onChange={v => setForm(p => ({ ...p, hsnCode: v }))} placeholder="e.g. 62046990" />
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Save Changes" />
      </div>
    </Modal>
  )
}

function VariantModal({ onClose, onSave, brands, categories }) {
  const [allProducts, setAllProducts] = useState([])
  const [form, setForm] = useState({ productId: '', size: '', color: '', costPrice: '', sellingPrice: '', barcode: '' })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    productApi.getAll().then(r => setAllProducts(r.data || [])).catch(() => {})
  }, [])

  const submit = async () => {
    if (!form.productId || !form.size || !form.color || !form.sellingPrice) {
      toast.error('Product, size, color and selling price required'); return
    }
    setLoading(true)
    try {
      await variantApi.create({
        productId:    form.productId,
        size:         form.size,
        color:        form.color,
        costPrice:    Number(form.costPrice || 0),
        sellingPrice: Number(form.sellingPrice),
        barcode:      form.barcode || undefined,
      })
      toast.success('Variant created!')
      onSave(); onClose()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  const previewGST = form.sellingPrice ? getGSTRate(Number(form.sellingPrice)) : null

  return (
    <Modal title="New Variant" onClose={onClose} wide>
      <div className="space-y-4">
        <div>
          <label className="label">Product *</label>
          <select className="select-field" value={form.productId} onChange={e => setForm(p => ({ ...p, productId: e.target.value }))}>
            <option value="">Select product...</option>
            {allProducts.map(p => <option key={p.id} value={p.id}>{p.name} — {p.brand?.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Size *" value={form.size} onChange={v => setForm(p => ({ ...p, size: v }))} placeholder="S / M / L / Free Size" />
          <Field label="Color *" value={form.color} onChange={v => setForm(p => ({ ...p, color: v }))} placeholder="Black / Navy / Maroon" />
          <Field label="Cost Price (₹)" value={form.costPrice} onChange={v => setForm(p => ({ ...p, costPrice: v }))} placeholder="0" type="number" />
          <div>
            <Field label="Selling Price (₹) *" value={form.sellingPrice} onChange={v => setForm(p => ({ ...p, sellingPrice: v }))} placeholder="0" type="number" />
            {previewGST && (
              <p className={`text-[10px] mt-1 font-medium ${previewGST === 18 ? 'text-orange-400' : 'text-cyan-400'}`}>
                GST: {previewGST}% (March 2026 rules: {previewGST === 18 ? '>₹2,500' : '≤₹2,500'}/piece)
              </p>
            )}
          </div>
        </div>
        <Field label="Barcode (optional — auto-generated if blank)" value={form.barcode} onChange={v => setForm(p => ({ ...p, barcode: v }))} placeholder="Leave blank for auto-generation" />
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Create Variant" />
      </div>
    </Modal>
  )
}

function EditVariantModal({ item, onClose, onSave, products }) {
  const [form, setForm] = useState({
    productId:    item?.productId    || '',
    size:         item?.size         || '',
    color:        item?.color        || '',
    costPrice:    item?.costPrice    ?? '',
    sellingPrice: item?.sellingPrice ?? '',
  })
  const [loading, setLoading] = useState(false)
  const previewGST = form.sellingPrice ? getGSTRate(Number(form.sellingPrice)) : null

  const submit = async () => {
    setLoading(true)
    try {
      await variantApi.update(item.id, {
        size:         form.size,
        color:        form.color,
        costPrice:    Number(form.costPrice),
        sellingPrice: Number(form.sellingPrice),
        productId:    form.productId || undefined,
      })
      toast.success('Variant updated!'); onSave(); onClose()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="Edit Variant" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="px-3 py-2 bg-surface-container rounded-lg text-xs font-mono text-on-surface-variant">
          Barcode: {item?.barcode}
        </div>
        <div>
          <label className="label">Product</label>
          <select className="select-field" value={form.productId} onChange={e => setForm(p => ({ ...p, productId: e.target.value }))}>
            {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Size" value={form.size} onChange={v => setForm(p => ({ ...p, size: v }))} placeholder="Size" />
          <Field label="Color" value={form.color} onChange={v => setForm(p => ({ ...p, color: v }))} placeholder="Color" />
          <Field label="Cost Price (₹)" value={form.costPrice} onChange={v => setForm(p => ({ ...p, costPrice: v }))} type="number" placeholder="0" />
          <div>
            <Field label="Selling Price (₹)" value={form.sellingPrice} onChange={v => setForm(p => ({ ...p, sellingPrice: v }))} type="number" placeholder="0" />
            {previewGST && (
              <p className={`text-[10px] mt-1 ${previewGST === 18 ? 'text-orange-400' : 'text-cyan-400'}`}>
                GST: {previewGST}%
              </p>
            )}
          </div>
        </div>
        <ModalFooter onClose={onClose} onSave={submit} loading={loading} label="Save Changes" />
      </div>
    </Modal>
  )
}

function ModalFooter({ onClose, onSave, loading, label }) {
  return (
    <div className="flex gap-3 pt-2">
      <button onClick={onClose} className="btn-secondary flex-1 justify-center">Cancel</button>
      <button onClick={onSave} disabled={loading} className="btn-primary flex-1 justify-center">
        {loading ? 'Saving...' : label}
      </button>
    </div>
  )
}
