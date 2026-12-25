import { useMemo, useState } from 'react';
import { X, RotateCcw, Loader2, AlertCircle } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';

const QUICK_REASONS = [
  'Damaged / Defective',
  'Expired / Near Expiry',
  'Wrong Item Purchased',
  'Customer Changed Mind',
];

export default function ReturnItemModal({ bill, onReturned, onClose }) {
  const { user } = useAuth();

  // Compute remaining returnable quantity per product in this bill
  const returnableItems = useMemo(() => {
    const items = bill?.items || [];
    const returns = bill?.returns || [];

    const returnedByProduct = new Map();
    for (const r of returns) {
      const pid = Number(r.product_id);
      returnedByProduct.set(pid, (returnedByProduct.get(pid) || 0) + Number(r.qty || 0));
    }

    const grouped = new Map();
    for (const item of items) {
      const pid = Number(item.product_id);
      const prev = grouped.get(pid) || {
        product_id: pid,
        product_name: item.product_name,
        sold_qty: 0,
        line_total: 0,
      };
      prev.sold_qty += Number(item.quantity || 0);
      prev.line_total += Number(item.line_total || 0);
      grouped.set(pid, prev);
    }

    return Array.from(grouped.values()).map((entry) => {
      const alreadyReturned = returnedByProduct.get(entry.product_id) || 0;
      const maxReturnable = Math.max(0, Number((entry.sold_qty - alreadyReturned).toFixed(3)));
      const unitNetPrice = entry.sold_qty > 0 ? entry.line_total / entry.sold_qty : 0;
      return { ...entry, alreadyReturned, maxReturnable, unitNetPrice };
    });
  }, [bill]);

  const firstAvailable = returnableItems.find((i) => i.maxReturnable > 0);
  const [selectedProductId, setSelectedProductId] = useState(
    firstAvailable ? String(firstAvailable.product_id) : ''
  );
  const [qty, setQty] = useState(firstAvailable ? String(Math.min(1, firstAvailable.maxReturnable)) : '');
  const [reason, setReason] = useState('Damaged / Defective');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!bill) return null;

  const selectedItem = returnableItems.find((i) => String(i.product_id) === String(selectedProductId));
  const numericQty = Number(qty) || 0;
  const refundPreview = selectedItem ? Math.max(0, numericQty * selectedItem.unitNetPrice) : 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!selectedItem) {
      setError('Select an item to return.');
      return;
    }
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setError('Enter a valid return quantity greater than 0.');
      return;
    }
    if (numericQty > selectedItem.maxReturnable) {
      setError(`Maximum returnable quantity is ${selectedItem.maxReturnable}.`);
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post(`/bills/${bill.id}/return`, {
        product_id: selectedItem.product_id,
        qty: numericQty,
        reason: reason.trim(),
        processed_by: user?.username || 'owner',
      });
      onReturned(data, selectedItem.product_name);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to process return.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Return / Refund Item</h3>
              <p className="text-xs text-slate-500 font-mono">{bill.bill_number}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!firstAvailable ? (
            <div className="py-6 text-center text-sm text-slate-500">
              All items on this bill have already been returned.
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Select Item to Return
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedProductId(nextId);
                    const found = returnableItems.find((i) => String(i.product_id) === nextId);
                    if (found) setQty(String(Math.min(1, found.maxReturnable)));
                    setError('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                >
                  {returnableItems.map((item) => (
                    <option
                      key={item.product_id}
                      value={item.product_id}
                      disabled={item.maxReturnable <= 0}
                    >
                      {item.product_name} — Sold: {item.sold_qty}
                      {item.alreadyReturned > 0 ? ` (Returned: ${item.alreadyReturned})` : ''} •
                      Max: {item.maxReturnable}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium text-slate-700">Return Quantity</label>
                  {selectedItem && (
                    <button
                      type="button"
                      onClick={() => setQty(String(selectedItem.maxReturnable))}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                    >
                      Max ({selectedItem.maxReturnable})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  max={selectedItem?.maxReturnable}
                  required
                  value={qty}
                  onChange={(e) => {
                    setQty(e.target.value);
                    setError('');
                  }}
                  className="w-full px-4 py-2.5 text-lg font-bold tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Reason</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {QUICK_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReason(r)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                        reason === r
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter return reason..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-amber-800 block">
                    Refund Amount
                  </span>
                  <span className="text-[11px] text-amber-700">
                    Stock qty will be auto-restored &amp; logged
                  </span>
                </div>
                <span className="text-xl font-bold text-amber-900 tabular-nums">
                  Rs. {refundPreview.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <span>Confirm Return &amp; Refund</span>
                  )}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
