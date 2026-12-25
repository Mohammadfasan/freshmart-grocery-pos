import { useState } from 'react';
import {
  X,
  Banknote,
  CreditCard,
  QrCode,
  SplitSquareHorizontal,
  BookOpen,
  Loader2,
  AlertCircle,
} from 'lucide-react';

const PAYMENT_MODES = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'qr', label: 'QR Pay', icon: QrCode },
  { id: 'split', label: 'Split', icon: SplitSquareHorizontal },
  { id: 'credit', label: 'Credit', icon: BookOpen },
];

export default function PaymentModal({
  grandTotal,
  itemCount,
  selectedCustomer = null,
  submitting,
  error,
  onConfirm,
  onClose,
}) {
  const [mode, setMode] = useState('cash');
  const [cashTendered, setCashTendered] = useState(String(grandTotal.toFixed(2)));
  const [splitCash, setSplitCash] = useState('');
  const [splitSecondMode, setSplitSecondMode] = useState('card');
  const [localError, setLocalError] = useState('');

  const cashNum = Number(cashTendered) || 0;
  const changeDue = Math.max(0, cashNum - grandTotal);

  const splitCashNum = Math.max(0, Number(splitCash) || 0);
  const splitRemaining = Math.max(0, Number((grandTotal - splitCashNum).toFixed(2)));

  const quickCashOptions = [
    grandTotal,
    Math.ceil(grandTotal / 100) * 100,
    Math.ceil(grandTotal / 500) * 500,
    Math.ceil(grandTotal / 1000) * 1000,
  ].filter((v, idx, arr) => v > 0 && arr.indexOf(v) === idx);

  function handleSubmit(e) {
    e.preventDefault();
    setLocalError('');

    if (mode === 'cash' && cashNum < grandTotal) {
      setLocalError(`Cash received must be at least Rs. ${grandTotal.toFixed(2)}.`);
      return;
    }

    if (mode === 'credit' && !selectedCustomer) {
      setLocalError('Please select a customer in the Cart sidebar before billing on Credit / Udhaar.');
      return;
    }

    if (mode === 'split') {
      if (splitCashNum <= 0 || splitCashNum >= grandTotal) {
        setLocalError(
          `Enter a cash portion between Rs. 1 and Rs. ${(grandTotal - 0.01).toFixed(2)} for split payment.`
        );
        return;
      }
      if (splitSecondMode === 'credit' && !selectedCustomer) {
        setLocalError('Please select a customer in the Cart sidebar to put the remaining split amount on Credit.');
        return;
      }
    }

    onConfirm({
      payment_mode: mode,
      credit_amount:
        mode === 'credit'
          ? grandTotal
          : mode === 'split' && splitSecondMode === 'credit'
            ? splitRemaining
            : 0,
      cashTendered: mode === 'cash' ? cashNum : mode === 'split' ? splitCashNum : grandTotal,
      changeDue: mode === 'cash' ? changeDue : 0,
      splitDetails:
        mode === 'split'
          ? { cash: splitCashNum, secondaryMode: splitSecondMode, secondaryAmount: splitRemaining }
          : null,
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Complete Payment</h3>
            <p className="text-xs text-slate-500">{itemCount} item(s) in bill</p>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Grand Total Display */}
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-5 py-4 flex items-center justify-between">
            <span className="text-sm font-semibold text-emerald-800">Amount Payable</span>
            <span className="text-3xl font-bold text-emerald-700 tabular-nums">
              Rs. {grandTotal.toFixed(2)}
            </span>
          </div>

          {/* Payment Mode Selector */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Payment Method
            </label>
            <div className="grid grid-cols-5 gap-2">
              {PAYMENT_MODES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    setLocalError('');
                  }}
                  className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    mode === id
                      ? id === 'credit'
                        ? 'bg-pink-500 text-white border-pink-500 shadow-xs'
                        : 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Cash Tendered + Change Calculator */}
          {mode === 'cash' && (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Cash Received (Rs.)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={cashTendered}
                  onChange={(e) => {
                    setCashTendered(e.target.value);
                    setLocalError('');
                  }}
                  className="w-full px-4 py-3 text-lg font-bold tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {quickCashOptions.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setCashTendered(String(amt.toFixed(2)));
                      setLocalError('');
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    Rs. {amt.toFixed(0)}
                  </button>
                ))}
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between">
                <span className="text-sm text-slate-600">Change to Return</span>
                <span className="text-lg font-bold text-slate-900 tabular-nums">
                  Rs. {changeDue.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {/* Split Payment Inputs */}
          {mode === 'split' && (
            <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Cash Portion (Rs.)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max={grandTotal}
                  placeholder="Enter cash amount"
                  value={splitCash}
                  onChange={(e) => {
                    setSplitCash(e.target.value);
                    setLocalError('');
                  }}
                  className="w-full px-3.5 py-2.5 text-base font-bold tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">Remaining via:</span>
                  {['card', 'qr', 'credit'].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSplitSecondMode(sec)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold uppercase cursor-pointer ${
                        splitSecondMode === sec
                          ? sec === 'credit'
                            ? 'bg-pink-500 text-white'
                            : 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {sec}
                    </button>
                  ))}
                </div>
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  Rs. {splitRemaining.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {/* Credit / Udhaar Summary */}
          {mode === 'credit' && (
            <div className="rounded-xl bg-pink-50 border border-pink-200 p-4 space-y-1.5 text-sm">
              {selectedCustomer ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-pink-700 font-medium">Customer</span>
                    <span className="font-bold text-slate-900">{selectedCustomer.name}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600 tabular-nums">
                    <span>Current Udhaar Balance</span>
                    <span>Rs. {Number(selectedCustomer.credit_balance || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold text-pink-700 tabular-nums pt-1 border-t border-pink-200/70">
                    <span>New Balance After Bill</span>
                    <span>
                      Rs. {(Number(selectedCustomer.credit_balance || 0) + grandTotal).toFixed(2)}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs font-medium text-pink-700">
                  No customer selected. Close this popup and select a customer from the Cart sidebar to bill on Credit / Udhaar.
                </p>
              )}
            </div>
          )}

          {(localError || error) && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{localError || error}</span>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[2] py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Bill...</span>
                </>
              ) : (
                <span>Confirm &amp; Print Receipt</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
