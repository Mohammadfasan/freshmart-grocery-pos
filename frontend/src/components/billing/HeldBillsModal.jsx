import { X, Clock, Play, Trash2 } from 'lucide-react';

export default function HeldBillsModal({ heldBills, onResume, onDelete, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <h3 className="text-base font-bold text-slate-900">
              Held Bills ({heldBills.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[65vh] overflow-y-auto space-y-3">
          {heldBills.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">
              No held bills right now. Click Hold when you have items in the cart to pause a bill.
            </p>
          ) : (
            heldBills.map((hb) => (
              <div
                key={hb.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {hb.label || 'Held Bill'} • {hb.items.length} item(s)
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Held at {new Date(hb.createdAt).toLocaleTimeString()} • Total:{' '}
                    <span className="font-semibold text-slate-700">
                      Rs. {Number(hb.total).toFixed(2)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResume(hb.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(hb.id)}
                    aria-label="Delete held bill"
                    className="p-2 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
