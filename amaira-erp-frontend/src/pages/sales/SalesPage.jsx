import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { saleApi } from '../../services/api'
import { Plus, Search, Eye } from 'lucide-react'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

export default function SalesPage() {
  const [sales,   setSales]   = useState([])
  const [loading, setLoading] = useState(true)
  const [search,  setSearch]  = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    saleApi.getAll()
      .then(r => setSales(r.data || []))
      .catch(() => toast.error('Failed to load sales'))
      .finally(() => setLoading(false))
  }, [])

  const filtered = sales.filter(s =>
    s.customerName?.toLowerCase().includes(search.toLowerCase()) ||
    s.invoiceNo?.toLowerCase().includes(search.toLowerCase()) ||
    s.mobileNumber?.includes(search)
  )

  // Backend returns totalAmount (schema field), not grandTotal
  const totalRevenue = filtered.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0)

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between page-header">
        <div>
          <h1 className="page-title">Sales</h1>
          <p className="page-subtitle">
            {loading ? 'Loading...' : `${sales.length} transactions in this branch`}
          </p>
        </div>
        <button onClick={() => navigate('/sales/new')} className="btn-primary">
          <Plus size={14} /> New Sale
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Transactions', value: sales.length,                                              color: 'text-on-surface' },
          { label: 'Total Revenue',      value: `₹${totalRevenue.toLocaleString('en-IN')}`,               color: 'text-primary' },
          { label: 'Filtered Results',   value: filtered.length,                                           color: 'text-on-surface-variant' },
        ].map(({ label, value, color }) => (
          <div key={label} className="stat-card">
            <p className={`font-display text-2xl font-semibold ${color}`}>{value}</p>
            <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="card">
        <div className="card-header flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
            <input
              className="input-field pl-9 py-2 text-xs"
              placeholder="Search invoice, customer, mobile..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-container rounded-none border-0">
          {loading ? (
            <div className="p-8 text-center text-outline text-sm">Loading sales...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-outline text-sm">
              {search ? 'No results match your search' : 'No sales found for this branch'}
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Items</th>
                  <th>Base</th>
                  <th>Total (incl. GST)</th>
                  <th>Date</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(sale => (
                  <tr key={sale.id}>
                    <td>
                      <span className="primary-text font-mono text-xs">{sale.invoiceNo || '—'}</span>
                    </td>
                    <td>
                      <p className="primary-text">{sale.customerName || 'Walk-in'}</p>
                      {sale.mobileNumber && (
                        <p className="text-outline text-[10px] mt-0.5">{sale.mobileNumber}</p>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${sale.saleType === 'ONLINE' ? 'badge-blue' : 'badge-cyan'}`}>
                        {sale.saleType}
                      </span>
                    </td>
                    <td>{sale.items?.length ?? 0}</td>
                    <td className="text-on-surface-variant text-xs">
                      ₹{(sale.subTotal ?? 0).toLocaleString('en-IN')}
                    </td>
                    <td>
                      <span className="text-primary font-medium">
                        ₹{(sale.totalAmount ?? 0).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="text-outline text-xs">
                      {sale.createdAt ? format(new Date(sale.createdAt), 'dd MMM yy') : '—'}
                    </td>
                    <td>
                      <button className="btn-ghost py-1 px-2">
                        <Eye size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
