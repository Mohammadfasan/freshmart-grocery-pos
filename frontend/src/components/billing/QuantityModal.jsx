import { useEffect, useRef, useState } from 'react';
import { X, Scale, Package } from 'lucide-react';

const UNIT_PRESETS = {
  kg: [0.25, 0.5, 1, 2, 5],
  g: [100, 250, 500, 750, 1000],
  L: [0.25, 0.5, 1, 2, 5],
  mL: [100, 250, 500, 750, 1000],
  pcs: [1, 2, 3, 5, 10],
};

export default function QuantityModal({ product, existingQty = 0, onConfirm, onClose }) {
  const unit = product?.unit || 'pcs';
  const presets = UNIT_PRESETS[unit] || UNIT_PRESETS.pcs;
  const maxAvailable = Math.max(0, Number(product?.stock_qty || 0) - existingQty);

  const [qty, setQty] = useState(unit === 'kg' || unit === 'L' ? '0.5' : unit === 'g' || unit === 'mL' ? '250' : '1');
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  if (!product) return null;

  const numericQty = Number(qty);
  const effectivePrice = Number(product.effective_price ?? product.selling_price);
  const previewTotal = Number.isFinite(numericQty) && numericQty > 0 ? numericQty * effectivePrice : 0;

  function handleSubmit(e) {
    e.preventDefault();
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setError('Enter a valid quantity greater than 0.');
      return;
    }
    if (numericQty > maxAvailable) {
      setError(`Only ${maxAvailable} ${unit} available in stock.`);
      return;
    }
    onConfirm(product, numericQty);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              {unit === 'pcs' ? <Package className="w-5 h-5" /> : <Scale className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">{product.name}</h3>
              <p className="text-xs text-slate-500 tabular-nums">
                Rs. {effectivePrice.toFixed(2)} / {unit} • Available: {maxAvailable} {unit}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Quick Select ({unit})
            </label>
            <div className="grid grid-cols-5 gap-2">
              {presets.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setQty(String(val));
                    setError('');
                  }}
                  className={`py-2.5 rounded-lg text-sm font-semibold tabular-nums border transition cursor-pointer ${
                    Number(qty) === val
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Custom Quantity ({unit})
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                type="number"
                step="any"
                min="0.001"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  setError('');
                }}
                className="w-full px-4 py-3 pr-14 text-lg font-bold tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                {unit}
              </span>
            </div>
            {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between">
            <span className="text-sm text-slate-600">Line Total</span>
            <span className="text-xl font-bold text-slate-900 tabular-nums">
              Rs. {previewTotal.toFixed(2)}
            </span>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs cursor-pointer"
            >
              Add to Cart
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
