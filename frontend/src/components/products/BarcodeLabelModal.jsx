import { useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { X, Printer, Save, CheckCircle2, Loader2 } from 'lucide-react';
import api from '../../api';

function BarcodeSvg({ value }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width: 1.6,
        height: 44,
        displayValue: true,
        fontSize: 11,
        margin: 4,
        background: '#ffffff',
        lineColor: '#0f172a',
      });
    } catch {
      // Ignore invalid barcode render
    }
  }, [value]);

  return <svg ref={svgRef} className="max-w-full h-auto mx-auto" />;
}

export default function BarcodeLabelModal({ product, onBarcodeSaved, onClose }) {
  const isGenerated = !product?.barcode;
  const barcodeValue = useMemo(() => {
    if (product?.barcode) return String(product.barcode);
    return `POS${String(product?.id || 0).padStart(6, '0')}`;
  }, [product]);

  const [copies, setCopies] = useState(4);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!product) return null;

  const displayPrice = Number(product.effective_price ?? product.selling_price ?? 0);

  async function handleSaveGeneratedBarcode() {
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('barcode', barcodeValue);
      const { data } = await api.put(`/products/${product.id}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSavedNotice(true);
      onBarcodeSaved?.(data);
    } catch {
      // Ignore error
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-2xl overflow-hidden">
        {/* Modal Header (not printed) */}
        <div className="no-print px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Print Barcode Sticker Label</h3>
            <p className="text-xs text-slate-500">
              {product.name} • {isGenerated ? 'Auto-generated loose item barcode' : `Barcode: ${barcodeValue}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Controls (not printed) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-slate-50 rounded-2xl border border-slate-200 p-3.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Sticker Copies:</span>
              {[1, 2, 4, 6, 8, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCopies(n)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums transition cursor-pointer ${
                    copies === n
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            {isGenerated && !savedNotice && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveGeneratedBarcode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save "{barcodeValue}" to Product</span>
              </button>
            )}

            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Saved to product!
              </span>
            )}
          </div>

          {/* Printable Sticker Sheet */}
          <div className="barcode-label-print-area grid grid-cols-2 sm:grid-cols-2 gap-3">
            {Array.from({ length: copies }).map((_, idx) => (
              <div
                key={idx}
                className="border border-dashed border-slate-300 rounded-xl p-3 bg-white text-center flex flex-col items-center justify-between"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  FreshMart Supermarket
                </p>
                <p className="text-xs font-bold text-slate-900 line-clamp-1 mt-0.5">
                  {product.name}
                </p>
                <p className="text-base font-extrabold text-slate-900 tabular-nums my-0.5">
                  Rs. {displayPrice.toFixed(2)}
                  <span className="text-[10px] font-medium text-slate-500 ml-0.5">
                    /{product.unit}
                  </span>
                </p>
                <BarcodeSvg value={barcodeValue} />
              </div>
            ))}
          </div>

          {/* Print / Close Buttons (not printed) */}
          <div className="no-print flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print {copies} Sticker{copies === 1 ? '' : 's'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
