import { useState } from 'react';
import { X, PackagePlus, Loader2, AlertCircle } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';

export default function RestockModal({ product, onRestocked, onClose }) {
  const { user } = useAuth();
  const [addedQty, setAddedQty] = useState('');
  const [costPrice, setCostPrice] = useState(String(product?.cost_price ?? ''));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!product) return null;

  const currentStock = Number(product.stock_qty || 0);
  const qtyNum = Number(addedQty) || 0;
  const projectedStock = Number((currentStock + Math.max(0, qtyNum)).toFixed(3));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Enter a restock quantity greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/stock/restock', {
        product_id: product.id,
        added_qty: qtyNum,
        cost_price: costPrice !== '' ? Number(costPrice) : undefined,
        added_by: user?.username || 'owner',
      });
      onRestocked(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to restock product.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Restock Product</h3>
              <p className="text-xs text-slate-500 truncate">{product.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Current Stock</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {currentStock} {product.unit}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">After Restock</span>
              <span className="font-bold text-emerald-700 tabular-nums">
                {projectedStock} {product.unit}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Quantity to Add ({product.unit}) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              min="0.001"
              required
              autoFocus
              value={addedQty}
              onChange={(e) => {
                setAddedQty(e.target.value);
                setError('');
              }}
              placeholder={`e.g. 20`}
              className="w-full px-3.5 py-2.5 text-base font-bold tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Cost Price per {product.unit} (Rs.)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-semibold tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
            <p className="text-xs text-slate-500 mt-1">
              Logged into <code className="text-slate-700">stock_logs</code> and updates product cost price.
            </p>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Confirm Restock</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
