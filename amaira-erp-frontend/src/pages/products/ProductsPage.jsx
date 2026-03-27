import { useEffect, useState } from 'react'
import { brandApi, categoryApi, productApi, variantApi } from '../../services/api'
import { Plus, Package, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import Modal from '../../components/ui/Modal'

const TABS = ['Brands', 'Categories', 'Products', 'Variants']

export default function ProductsPage() {
  const [tab,        setTab]        = useState('Brands')
  const [brands,     setBrands]     = useState([])
  const [categories, setCategories] = useState([])
  const [products,   setProducts]   = useState([])
  const [variants,   setVariants]   = useState([])
  const [loading,    setLoading]    = useState(false)
  const [modal,      setModal]      = useState(null)

  // Load ALL reference data on mount so modals have what they need
  useEffect(() => {
    brandApi.getAll().then(r => setBrands(r.data)).catch(() => {})
    categoryApi.getAll().then(r => setCategories(r.data)).catch(() => {})
  }, [])

  // Load tab-specific data when tab changes
  useEffect(() => { fetchTabData() }, [tab])

  const fetchTabData = async () => {
    setLoading(true)
    try {
      if (tab === 'Brands') {
        const r = await brandApi.getAll(); setBrands(r.data)
      } else if (tab === 'Categories') {
        const r = await categoryApi.getAll(); setCategories(r.data)
      } else if (tab === 'Products') {
        // Load all variants which include product info
        const r = await variantApi.getAll()
        // Extract unique products from variants
        const seen = new Set()
        const prods = []
        r.data.forEach(v => {
          if (v.product && !seen.has(v.product.id)) {
            seen.add(v.product.id)
            prods.push(v.product)
          }
        })
        setProducts(prods)
      } else if (tab === 'Variants') {
        const r = await variantApi.getAll(); setVariants(r.data)
      }
    } catch { toast.error('Failed to load data') }
    finally { setLoading(false) }
  }

  // Map tab name → modal key
  const getModalKey = () => {
    if (tab === 'Brands')     return 'brand'
    if (tab === 'Categories') return 'category'
    if (tab === 'Products')   return 'product'
    if (tab === 'Variants')   return 'variant'
    return null
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between page-header">
        <div>
          <h1 className="page-title">Products</h1>
          <p className="page-subtitle">Manage brands, categories, products & variants</p>
        </div>
        <button onClick={() => setModal(getModalKey())} className="btn-primary">
          <Plus size={14} /> Add {tab.slice(0, -1)}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200
              ${tab === t
                ? 'bg-primary/15 text-primary-dim border border-primary/25'
                : 'text-on-surface-variant hover:text-on-surface'}`}>
            {t}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card">
        {loading ? (
          <div className="p-8 text-center text-outline text-sm">Loading...</div>
        ) : (
          <>
            {tab === 'Brands'     && <BrandsTable     brands={brands} />}
            {tab === 'Categories' && <CategoriesTable categories={categories} />}
            {tab === 'Products'   && <ProductsTable   products={products} />}
            {tab === 'Variants'   && <VariantsTable   variants={variants} />}
          </>
        )}
      </div>

      {/* Modals */}
      {modal === 'brand'    && <BrandModal    onClose={() => setModal(null)} onSave={fetchTabData} />}
      {modal === 'category' && <CategoryModal onClose={() => setModal(null)} onSave={fetchTabData} categories={categories} />}
      {modal === 'product'  && <ProductModal  onClose={() => setModal(null)} onSave={fetchTabData} brands={brands} categories={categories} />}
      {modal === 'variant'  && <VariantModal  onClose={() => setModal(null)} onSave={fetchTabData} brands={brands} categories={categories} />}
    </div>
  )
}

// ─── Tables ───────────────────────────────────────────────────────────────────

function BrandsTable({ brands }) {
  return (
    <div className="table-container rounded-xl border-0">
      {brands.length === 0 ? <Empty label="No brands yet" /> : (
        <table className="table">
          <thead><tr><th>Brand Name</th><th>Code</th><th>Created</th></tr></thead>
          <tbody>
            {brands.map(b => (
              <tr key={b.id}>
                <td><span className="primary-text">{b.name}</span></td>
                <td><span className="font-mono text-xs badge-cyan badge">{b.brandCode}</span></td>
                <td>{new Date(b.createdAt).toLocaleDateString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function CategoriesTable({ categories }) {
  const levelColors = ['', 'badge-cyan', 'badge-blue', 'badge-green']
  const levelLabels = ['', 'Main', 'Sub', 'Product Type']
  return (
    <div className="table-container rounded-xl border-0">
      {categories.length === 0 ? <Empty label="No categories yet" /> : (
        <table className="table">
          <thead><tr><th>Category</th><th>Level</th><th>Parent</th></tr></thead>
          <tbody>
            {categories.map(c => (
              <tr key={c.id}>
                <td>
                  <div className="flex items-center gap-1">
                    {Array(c.level - 1).fill(0).map((_, i) => (
                      <ChevronRight key={i} size={10} className="text-outline" />
                    ))}
                    <span className="primary-text">{c.name}</span>
                  </div>
                </td>
                <td><span className={`badge ${levelColors[c.level] || ''}`}>{levelLabels[c.level]}</span></td>
                <td>{c.parent?.name || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function ProductsTable({ products }) {
  return (
    <div className="table-container rounded-xl border-0">
      {products.length === 0 ? (
        <div className="p-8 text-center text-outline text-sm">
          <Package size={32} className="mx-auto mb-3 opacity-20" />
          No products yet. Click "Add Product" to create one.
        </div>
      ) : (
        <table className="table">
          <thead>
            <tr><th>Product Name</th><th>Brand</th><th>Category</th><th>HSN Code</th><th>GST %</th></tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id}>
                <td><span className="primary-text">{p.name}</span></td>
                <td>{p.brand?.name || '—'}</td>
                <td>{p.category?.name || '—'}</td>
                <td><span className="font-mono text-xs text-on-surface-variant">{p.hsnCode || '—'}</span></td>
                <td>
                  {p.gstPercent != null
                    ? <span className="badge badge-cyan">{p.gstPercent}%</span>
                    : <span className="text-outline text-xs">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function VariantsTable({ variants }) {
  return (
    <div className="table-container rounded-xl border-0">
      {variants.length === 0 ? <Empty label="No variants yet" /> : (
        <table className="table">
          <thead>
            <tr>
              <th>Product</th><th>Brand</th><th>Size</th><th>Color</th>
              <th>Barcode</th><th>HSN</th><th>GST%</th><th>Cost</th><th>Selling</th>
            </tr>
          </thead>
          <tbody>
            {variants.map(v => (
              <tr key={v.id}>
                <td><span className="primary-text">{v.product?.name || '—'}</span></td>
                <td>{v.product?.brand?.name || '—'}</td>
                <td>{v.size}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full border border-outline-variant/20 flex-shrink-0"
                         style={{ background: v.color?.toLowerCase() }} />
                    {v.color}
                  </div>
                </td>
                <td><span className="font-mono text-xs text-outline">{v.barcode}</span></td>
                <td><span className="font-mono text-xs text-on-surface-variant">{v.product?.hsnCode || '—'}</span></td>
                <td>
                  {v.product?.gstPercent != null
                    ? <span className="badge badge-cyan">{v.product.gstPercent}%</span>
                    : '—'}
                </td>
                <td>₹{v.costPrice?.toLocaleString('en-IN')}</td>
                <td className="text-primary font-medium">₹{v.sellingPrice?.toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function Empty({ label }) {
  return <div className="p-8 text-center text-outline text-sm">{label}</div>
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function BrandModal({ onClose, onSave }) {
  const [form,    setForm]    = useState({ name: '', brandCode: '' })
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    if (!form.name || !form.brandCode) { toast.error('All fields required'); return }
    setLoading(true)
    try {
      await brandApi.create(form)
      toast.success('Brand created!')
      onSave(); onClose()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="New Brand" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Brand Name"  value={form.name}      onChange={v => setForm(p => ({ ...p, name: v }))}                       placeholder="e.g. Amaira" />
        <Field label="Brand Code"  value={form.brandCode} onChange={v => setForm(p => ({ ...p, brandCode: v.toUpperCase() }))}    placeholder="e.g. AMA (3 letters)" />
        <div className="flex gap-3 pt-2">
          <button onClick={onClose}                         className="btn-secondary flex-1 justify-center">Cancel</button>
          <button onClick={submit}  disabled={loading}      className="btn-primary   flex-1 justify-center">{loading ? 'Creating...' : 'Create Brand'}</button>
        </div>
      </div>
    </Modal>
  )
}

function CategoryModal({ onClose, onSave, categories }) {
  const [form,    setForm]    = useState({ name: '', level: '1', parentId: '' })
  const [loading, setLoading] = useState(false)

  const parentCandidates = categories.filter(c => c.level === Number(form.level) - 1)

  const submit = async () => {
    if (!form.name) { toast.error('Name required'); return }
    if (Number(form.level) > 1 && !form.parentId) { toast.error('Please select a parent category'); return }
    setLoading(true)
    try {
      await categoryApi.create({
        name:     form.name,
        level:    Number(form.level),
        parentId: form.parentId || undefined,
      })
      toast.success('Category created!')
      onSave(); onClose()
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
            <label className="label">
              Parent Category
              {parentCandidates.length === 0 && (
                <span className="text-red-400 ml-2 normal-case">
                  — No Level {Number(form.level) - 1} categories exist yet
                </span>
              )}
            </label>
            <select className="select-field" value={form.parentId}
              onChange={e => setForm(p => ({ ...p, parentId: e.target.value }))}>
              <option value="">Select parent...</option>
              {parentCandidates.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex gap-3 pt-2">
          <button onClick={onClose}               className="btn-secondary flex-1 justify-center">Cancel</button>
          <button onClick={submit} disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'Creating...' : 'Create Category'}</button>
        </div>
      </div>
    </Modal>
  )
}

function ProductModal({ onClose, onSave, brands, categories }) {
  const [form,    setForm]    = useState({ name: '', brandId: '', categoryId: '', hsnCode: '', gstPercent: '5' })
  const [loading, setLoading] = useState(false)

  const lvl3 = categories.filter(c => c.level === 3)

  const submit = async () => {
    if (!form.name)       { toast.error('Product name required'); return }
    if (!form.brandId)    { toast.error('Select a brand'); return }
    if (!form.categoryId) { toast.error('Select a product type (Level 3 category)'); return }
    setLoading(true)
    try {
      await productApi.create({
        name:       form.name,
        brandId:    form.brandId,
        categoryId: form.categoryId,
        hsnCode:    form.hsnCode    || undefined,
        gstPercent: form.gstPercent ? Number(form.gstPercent) : undefined,
      })
      toast.success('Product created!')
      onSave(); onClose()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="New Product" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Product Name" value={form.name}
          onChange={v => setForm(p => ({ ...p, name: v }))} placeholder="e.g. Premium Hijab" />

        <div>
          <label className="label">Brand</label>
          <select className="select-field" value={form.brandId}
            onChange={e => setForm(p => ({ ...p, brandId: e.target.value }))}>
            <option value="">Select brand...</option>
            {brands.map(b => <option key={b.id} value={b.id}>{b.name} ({b.brandCode})</option>)}
          </select>
        </div>

        <div>
          <label className="label">Product Type (Level 3 Category only)</label>
          <select className="select-field" value={form.categoryId}
            onChange={e => setForm(p => ({ ...p, categoryId: e.target.value }))}>
            <option value="">Select product type...</option>
            {lvl3.length === 0
              ? <option disabled>No Level 3 categories — create one first</option>
              : lvl3.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {lvl3.length === 0 && (
            <p className="text-red-400 text-xs mt-1">
              ⚠ You need a Level 3 (Product Type) category first. Go to Categories tab.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="HSN Code"   value={form.hsnCode}    onChange={v => setForm(p => ({ ...p, hsnCode: v }))}    placeholder="e.g. 62046990" />
          <div>
            <label className="label">GST %</label>
            <select className="select-field" value={form.gstPercent}
              onChange={e => setForm(p => ({ ...p, gstPercent: e.target.value }))}>
              {['0', '5', '12', '18', '28'].map(g => (
                <option key={g} value={g}>{g}%</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button onClick={onClose}               className="btn-secondary flex-1 justify-center">Cancel</button>
          <button onClick={submit} disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'Creating...' : 'Create Product'}</button>
        </div>
      </div>
    </Modal>
  )
}

function VariantModal({ onClose, onSave, brands, categories }) {
  const [allVariants, setAllVariants] = useState([])
  const [form, setForm] = useState({
    productId: '', size: '', color: '', costPrice: '', sellingPrice: '', barcode: '',
  })
  const [newProduct, setNewProduct] = useState({ name: '', brandId: '', categoryId: '', hsnCode: '', gstPercent: '5' })
  const [mode,    setMode]    = useState('new')
  const [loading, setLoading] = useState(false)

  const lvl3 = categories.filter(c => c.level === 3)

  // Load existing products for 'existing' mode
  useEffect(() => {
    if (mode === 'existing') {
      variantApi.getAll().then(r => setAllVariants(r.data)).catch(() => {})
    }
  }, [mode])

  // Unique products from loaded variants
  const existingProducts = (() => {
    const seen = new Set(); const list = []
    allVariants.forEach(v => { if (v.product && !seen.has(v.product.id)) { seen.add(v.product.id); list.push(v.product) } })
    return list
  })()

  const submit = async () => {
    if (!form.size || !form.color || !form.sellingPrice || !form.barcode) {
      toast.error('Size, color, selling price and barcode are required'); return
    }
    setLoading(true)
    try {
      let productId = form.productId
      if (mode === 'new') {
        if (!newProduct.name || !newProduct.brandId || !newProduct.categoryId) {
          toast.error('Fill product name, brand and product type'); setLoading(false); return
        }
        const r = await productApi.create({
          name: newProduct.name, brandId: newProduct.brandId, categoryId: newProduct.categoryId,
          hsnCode: newProduct.hsnCode || undefined,
          gstPercent: newProduct.gstPercent ? Number(newProduct.gstPercent) : undefined,
        })
        productId = r.data.product.id
      }
      if (!productId) { toast.error('Select a product'); setLoading(false); return }
      await variantApi.create({
        productId,
        size:         form.size,
        color:        form.color,
        costPrice:    Number(form.costPrice || 0),
        sellingPrice: Number(form.sellingPrice),
        barcode:      form.barcode,
      })
      toast.success('Variant created!')
      onSave(); onClose()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setLoading(false) }
  }

  return (
    <Modal title="New Variant" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex gap-2">
          {[['new', 'Create New Product'], ['existing', 'Use Existing Product']].map(([m, label]) => (
            <button key={m} onClick={() => setMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs border transition-all
                ${mode === m
                  ? 'bg-primary/15 border-primary/30 text-primary-dim'
                  : 'border-outline-variant/15 text-on-surface-variant hover:border-outline-variant/20'}`}>
              {label}
            </button>
          ))}
        </div>

        {mode === 'new' ? (
          <div className="grid grid-cols-2 gap-3 p-3 bg-surface-container rounded-lg border border-outline-variant/15">
            <Field label="Product Name"  value={newProduct.name}
              onChange={v => setNewProduct(p => ({ ...p, name: v }))}  placeholder="Product name" />
            <div>
              <label className="label">Brand</label>
              <select className="select-field" value={newProduct.brandId}
                onChange={e => setNewProduct(p => ({ ...p, brandId: e.target.value }))}>
                <option value="">Select brand</option>
                {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Product Type (Level 3)</label>
              <select className="select-field" value={newProduct.categoryId}
                onChange={e => setNewProduct(p => ({ ...p, categoryId: e.target.value }))}>
                <option value="">Select type</option>
                {lvl3.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">HSN Code</label>
              <input className="input-field" placeholder="e.g. 62046990"
                value={newProduct.hsnCode} onChange={e => setNewProduct(p => ({ ...p, hsnCode: e.target.value }))} />
            </div>
            <div>
              <label className="label">GST %</label>
              <select className="select-field" value={newProduct.gstPercent}
                onChange={e => setNewProduct(p => ({ ...p, gstPercent: e.target.value }))}>
                {['0','5','12','18','28'].map(g => <option key={g} value={g}>{g}%</option>)}
              </select>
            </div>
          </div>
        ) : (
          <div>
            <label className="label">Select Product</label>
            <select className="select-field" value={form.productId}
              onChange={e => setForm(p => ({ ...p, productId: e.target.value }))}>
              <option value="">Select product...</option>
              {existingProducts.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.brand?.name || ''} {p.gstPercent != null ? `(GST ${p.gstPercent}%)` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Size"             value={form.size}         onChange={v => setForm(p => ({ ...p, size: v }))}          placeholder="XS / S / M / L / XL / Free" />
          <Field label="Color"            value={form.color}        onChange={v => setForm(p => ({ ...p, color: v }))}         placeholder="Black / Red / Navy Blue" />
          <Field label="Cost Price (₹)"   value={form.costPrice}    onChange={v => setForm(p => ({ ...p, costPrice: v }))}     placeholder="0.00"    type="number" />
          <Field label="Selling Price (₹)"value={form.sellingPrice} onChange={v => setForm(p => ({ ...p, sellingPrice: v }))} placeholder="0.00"    type="number" />
        </div>
        <Field label="Barcode (unique)" value={form.barcode} onChange={v => setForm(p => ({ ...p, barcode: v }))} placeholder="Scan or type barcode" />

        <div className="flex gap-3 pt-2">
          <button onClick={onClose}               className="btn-secondary flex-1 justify-center">Cancel</button>
          <button onClick={submit} disabled={loading} className="btn-primary flex-1 justify-center">{loading ? 'Creating...' : 'Create Variant'}</button>
        </div>
      </div>
    </Modal>
  )
}

function Field({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input type={type} className="input-field" placeholder={placeholder} value={value}
        onChange={e => onChange(e.target.value)} />
    </div>
  )
}
