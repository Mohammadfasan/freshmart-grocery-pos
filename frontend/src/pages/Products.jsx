import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Package,
  Pencil,
  Trash2,
  PackagePlus,
  Tag,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
  History,
  RefreshCw,
  Printer,
} from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';
import ProductFormModal from '../components/products/ProductFormModal';
import RestockModal from '../components/products/RestockModal';
import BarcodeLabelModal from '../components/products/BarcodeLabelModal';

function Thumbnail({ src, alt }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
        <Package className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
    />
  );
}

export default function Products() {
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'logs'
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Stock logs state (Owner only)
  const [stockLogs, setStockLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [formModalState, setFormModalState] = useState({ open: false, product: null });
  const [restockProduct, setRestockProduct] = useState(null);
  const [labelProduct, setLabelProduct] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Toast
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const { data } = await api.get('/products');
      setProducts(data);
    } catch (err) {
      setLoadError(
        err.response?.data?.error || 'Could not load products. Verify backend is running.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStockLogs = useCallback(async () => {
    try {
      setLoadingLogs(true);
      setLogsError('');
      const { data } = await api.get('/stock/logs', { params: { limit: 100 } });
      setStockLogs(data);
    } catch (err) {
      setLogsError(err.response?.data?.error || 'Could not load stock logs.');
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
    fetchStockLogs();
  }, [fetchProducts, fetchStockLogs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return stockLogs;
    return stockLogs.filter(
      (l) =>
        (l.product_name || '').toLowerCase().includes(q) ||
        (l.added_by || '').toLowerCase().includes(q)
    );
  }, [stockLogs, logSearch]);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set).sort();
  }, [products]);

  const stats = useMemo(() => {
    let low = 0;
    let out = 0;
    let activeOffers = 0;
    for (const p of products) {
      const qty = Number(p.stock_qty || 0);
      const alertLvl = Number(p.low_stock_alert || 5);
      if (qty <= 0) out++;
      else if (qty <= alertLvl) low++;
      if (p.offer_active) activeOffers++;
    }
    return { total: products.length, low, out, activeOffers };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;

      const qty = Number(p.stock_qty || 0);
      const alertLvl = Number(p.low_stock_alert || 5);
      if (statusFilter === 'low' && !(qty > 0 && qty <= alertLvl)) return false;
      if (statusFilter === 'out' && !(qty <= 0)) return false;
      if (statusFilter === 'offers' && !p.offer_active) return false;

      if (q) {
        return (
          (p.name || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, search, categoryFilter, statusFilter]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast('success', `Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        err.response?.data?.error || 'Could not delete product.'
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Layout>
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium border ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-emerald-600 text-white border-emerald-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            Products &amp; Stock Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage inventory, Cloudinary images, date-based offers, and restock logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormModalState({ open: true, product: null })}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {/* Owner Tabs: Products Inventory vs Stock Logs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-slate-100 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition cursor-pointer ${
            activeTab === 'inventory'
              ? 'bg-slate-900 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Products ({products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('logs');
            fetchStockLogs();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-slate-900 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Stock Logs ({stockLogs.length})</span>
        </button>
      </div>

      {activeTab === 'logs' ? (
        <div className="bg-white border border-slate-100 rounded-3xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Recent Restock &amp; Stock Adjustment Logs
              </h2>
              <p className="text-xs text-slate-500">
                Showing latest {filteredLogs.length} entries from <code className="text-slate-700">stock_logs</code>.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter by product or staff..."
                  className="pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <button
                type="button"
                onClick={fetchStockLogs}
                disabled={loadingLogs}
                title="Refresh stock logs"
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loadingLogs ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loadingLogs ? (
            <div className="p-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span className="text-sm">Loading stock logs...</span>
            </div>
          ) : logsError ? (
            <div className="p-10 text-center text-sm text-red-700">{logsError}</div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              No stock log entries found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4 text-right">Qty Added / Removed</th>
                    <th className="py-3 px-4 text-right">Unit Cost (Rs.)</th>
                    <th className="py-3 px-4">Added By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredLogs.map((log) => {
                    const qty = Number(log.added_qty || 0);
                    const isPositive = qty >= 0;
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap text-xs">
                          {log.log_date ? new Date(log.log_date).toLocaleString() : '—'}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {log.product_name}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                              isPositive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {isPositive ? `+${qty}` : qty}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                          Rs. {Number(log.cost_price || 0).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-xs font-medium text-slate-700">
                            {log.added_by || 'owner'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Quick Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`bg-white border rounded-3xl shadow-sm p-5 text-left transition cursor-pointer ${
            statusFilter === 'all' ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-100 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">Total Products</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{stats.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('offers')}
          className={`bg-white border rounded-3xl shadow-sm p-5 text-left transition cursor-pointer ${
            statusFilter === 'offers' ? 'border-indigo-500 ring-2 ring-indigo-500/15' : 'border-slate-100 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">Active Offers</p>
          <p className="text-2xl font-bold text-indigo-600 tabular-nums mt-1">
            {stats.activeOffers}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('low')}
          className={`bg-white border rounded-3xl shadow-sm p-5 text-left transition cursor-pointer ${
            statusFilter === 'low' ? 'border-amber-500 ring-2 ring-amber-500/15' : 'border-slate-100 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">Low Stock</p>
          <p className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{stats.low}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('out')}
          className={`bg-white border rounded-3xl shadow-sm p-5 text-left transition cursor-pointer ${
            statusFilter === 'out' ? 'border-red-500 ring-2 ring-red-500/15' : 'border-slate-100 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">Out of Stock</p>
          <p className="text-2xl font-bold text-red-600 tabular-nums mt-1">{stats.out}</p>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-100 rounded-3xl shadow-sm p-3.5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, barcode, or category..."
            className="w-full pl-11 pr-9 py-2.5 text-sm bg-slate-100 border border-transparent rounded-full focus:bg-white focus:border-slate-300 focus:outline-none transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-4 py-2.5 text-sm bg-slate-100 border border-transparent rounded-full text-slate-700 font-medium focus:bg-white focus:border-slate-300 focus:outline-none cursor-pointer"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 text-sm bg-slate-100 border border-transparent rounded-full text-slate-700 font-medium focus:bg-white focus:border-slate-300 focus:outline-none cursor-pointer"
        >
          <option value="all">All Stock Status</option>
          <option value="offers">Active Offers Only</option>
          <option value="low">Low Stock Only</option>
          <option value="out">Out of Stock Only</option>
        </select>
      </div>

      {/* Products Table */}
      <div className="bg-white border border-slate-100 rounded-3xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
            <span className="text-sm">Loading inventory...</span>
          </div>
        ) : loadError ? (
          <div className="p-10 text-center">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={fetchProducts}
              className="mt-3 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Package className="w-8 h-8 mx-auto mb-2 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">No products match your filters</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3.5 px-4">Product</th>
                  <th className="py-3.5 px-4">Category / Unit</th>
                  <th className="py-3.5 px-4 text-right">Cost</th>
                  <th className="py-3.5 px-4 text-right">Selling</th>
                  <th className="py-3.5 px-4">Offer / Discount</th>
                  <th className="py-3.5 px-4">Stock Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((p) => {
                  const qty = Number(p.stock_qty || 0);
                  const alertLvl = Number(p.low_stock_alert || 5);
                  const isOut = qty <= 0;
                  const isLow = !isOut && qty <= alertLvl;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Thumbnail + Name + Barcode */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[210px]">
                          <Thumbnail src={p.image_url} alt={p.name} />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                              {p.name}
                            </p>
                            <p className="text-xs text-slate-500 font-mono">
                              {p.barcode || 'Loose / Weight Item'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Category & Unit */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-slate-700 font-medium">{p.category || '—'}</p>
                        <span className="inline-block mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {p.unit}
                        </span>
                      </td>

                      {/* Cost Price */}
                      <td className="py-3 px-4 text-right tabular-nums text-slate-600 whitespace-nowrap">
                        Rs. {Number(p.cost_price || 0).toFixed(2)}
                      </td>

                      {/* Selling Price */}
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <p className="font-bold text-slate-900">
                          Rs. {Number(p.selling_price || 0).toFixed(2)}
                        </p>
                        {p.offer_active && (
                          <p className="text-xs font-semibold text-emerald-700">
                            Now Rs. {Number(p.effective_price).toFixed(2)}
                          </p>
                        )}
                      </td>

                      {/* Active Discount / Offer Badge (bg-indigo-500) */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {p.offer_active ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500 text-white">
                              <Tag className="w-3 h-3" />
                              {p.discount_type === 'percent'
                                ? `${Number(p.discount_value)}% OFF`
                                : `Rs. ${Number(p.discount_value)} OFF`}
                            </span>
                            {(p.offer_start_date || p.offer_end_date) && (
                              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                                {p.offer_start_date || '…'} → {p.offer_end_date || '…'}
                              </p>
                            )}
                          </div>
                        ) : p.discount_type && p.discount_type !== 'none' && Number(p.discount_value) > 0 ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
                            Scheduled / Expired
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">None</span>
                        )}
                      </td>

                      {/* Stock Status Badge */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                            isOut
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : isLow
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isOut
                                ? 'bg-red-500'
                                : isLow
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                          />
                          {isOut
                            ? 'Out of Stock'
                            : isLow
                              ? `Low (${qty} ${p.unit})`
                              : `In Stock (${qty} ${p.unit})`}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          Alert ≤ {alertLvl} {p.unit}
                        </p>
                      </td>

                      {/* Actions: Restock, Edit, Delete (bg-red-500) */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setLabelProduct(p)}
                            title="Print barcode label sticker"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Label</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setRestockProduct(p)}
                            title="Restock product"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            <span>Restock</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setFormModalState({ open: true, product: p })}
                            title="Edit product"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError('');
                              setDeleteTarget(p);
                            }}
                            title="Delete product"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500 hover:bg-red-600 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Add / Edit Product Modal */}
      {formModalState.open && (
        <ProductFormModal
          product={formModalState.product}
          categories={categories}
          onSaved={(saved, wasEdit) => {
            setFormModalState({ open: false, product: null });
            showToast(
              'success',
              wasEdit ? `Updated "${saved.name}".` : `Added "${saved.name}".`
            );
            fetchProducts();
          }}
          onClose={() => setFormModalState({ open: false, product: null })}
        />
      )}

      {/* Restock Modal */}
      {restockProduct && (
        <RestockModal
          product={restockProduct}
          onRestocked={(res) => {
            setRestockProduct(null);
            showToast(
              'success',
              `Restocked "${res.product.name}" to ${res.product.stock_qty} ${res.product.unit}.`
            );
            fetchProducts();
            fetchStockLogs();
          }}
          onClose={() => setRestockProduct(null)}
        />
      )}

      {/* Barcode Sticker Label Modal */}
      {labelProduct && (
        <BarcodeLabelModal
          product={labelProduct}
          onBarcodeSaved={(updated) => {
            showToast('success', `Saved barcode "${updated.barcode}" to ${updated.name}.`);
            fetchProducts();
          }}
          onClose={() => setLabelProduct(null)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Product?</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-semibold text-slate-900">{deleteTarget.name}</span>?
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Product</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
