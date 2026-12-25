import { useState } from 'react';
import {
  X,
  Vault,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import api from '../../api';

export default function ShiftModal({
  mode, // 'open' | 'close'
  userId,
  username,
  role,
  activeShift,
  breakdown,
  onShiftOpened,
  onShiftClosed,
  onClose,
}) {
  const [openingCash, setOpeningCash] = useState('5000');
  const [actualCash, setActualCash] = useState(
    breakdown ? String(Number(breakdown.expected_cash || 0).toFixed(2)) : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [closedSummary, setClosedSummary] = useState(null);

  const expectedCash = Number(breakdown?.expected_cash || activeShift?.expected_cash || 0);
  const actualNum = Number(actualCash);
  const liveDiff =
    actualCash !== '' && Number.isFinite(actualNum)
      ? Number((actualNum - expectedCash).toFixed(2))
      : null;

  async function handleOpenShift(e) {
    e.preventDefault();
    setError('');
    const amt = Number(openingCash);
    if (!Number.isFinite(amt) || amt < 0) {
      setError('Enter a valid opening cash amount (0 or greater).');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/shifts/open', {
        user_id: userId,
        opening_cash: amt,
      });
      onShiftOpened(data.shift, data.breakdown);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not open shift.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseShift(e) {
    e.preventDefault();
    setError('');
    if (!Number.isFinite(actualNum) || actualNum < 0) {
      setError('Enter a valid actual cash amount counted in the drawer.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/shifts/close', {
        shift_id: activeShift?.id,
        user_id: userId,
        actual_cash: actualNum,
      });
      setClosedSummary(data.breakdown);
      onShiftClosed(data.shift, data.breakdown);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not close shift.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full text-white flex items-center justify-center ${
                mode === 'open' ? 'bg-emerald-500' : 'bg-slate-900'
              }`}
            >
              <Vault className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {closedSummary
                  ? 'Shift Closed'
                  : mode === 'open'
                    ? 'Open Cash Drawer Shift'
                    : 'Close Shift & Count Drawer'}
              </h3>
              <p className="text-xs text-slate-500">Staff: {username || 'Cashier'}</p>
            </div>
          </div>

          {(mode === 'close' || role === 'owner' || closedSummary) && (
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Closed Summary View */}
        {closedSummary ? (
          <div className="p-6 space-y-4">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div className="text-xs text-emerald-800">
                <p className="font-bold text-sm">Shift closed &amp; reconciled</p>
                <p>Cash drawer snapshot saved to PostgreSQL.</p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Opening Cash</span>
                <span>Rs. {Number(closedSummary.opening_cash).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>+ Cash Sales</span>
                <span>Rs. {Number(closedSummary.cash_sales).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-amber-700">
                <span>- Cash Refunds</span>
                <span>Rs. {Number(closedSummary.cash_refunds).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Expected Cash</span>
                <span>Rs. {Number(closedSummary.expected_cash).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900">
                <span>Actual Counted</span>
                <span>Rs. {Number(closedSummary.actual_cash).toFixed(2)}</span>
              </div>
              <div
                className={`flex justify-between font-bold pt-2 border-t border-slate-200 ${
                  closedSummary.difference === 0
                    ? 'text-emerald-700'
                    : closedSummary.difference > 0
                      ? 'text-blue-600'
                      : 'text-red-600'
                }`}
              >
                <span>Difference</span>
                <span>
                  {closedSummary.difference > 0 ? '+' : ''}Rs.{' '}
                  {Number(closedSummary.difference).toFixed(2)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : mode === 'open' ? (
          /* Open Shift Form */
          <form onSubmit={handleOpenShift} className="p-6 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <p className="text-sm text-slate-600">
              Count the starting cash float in your register drawer to open your billing shift.
            </p>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Opening Cash Float (Rs.)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                autoFocus
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="w-full px-4 py-3 text-xl font-bold tabular-nums border border-slate-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[0, 2000, 5000, 10000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setOpeningCash(String(val))}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  Rs. {val.toLocaleString('en-US')}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              {role === 'owner' && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Skip for Now
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3 rounded-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening...</span>
                  </>
                ) : (
                  <span>Start Shift</span>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* Close Shift Form */
          <form onSubmit={handleCloseShift} className="p-6 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Opening Cash</span>
                <span>Rs. {Number(breakdown?.opening_cash || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>+ Cash Sales</span>
                <span>Rs. {Number(breakdown?.cash_sales || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-amber-700">
                <span>- Cash Refunds</span>
                <span>Rs. {Number(breakdown?.cash_refunds || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Expected Cash</span>
                <span>Rs. {expectedCash.toFixed(2)}</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Actual Cash Counted in Drawer (Rs.)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                autoFocus
                value={actualCash}
                onChange={(e) => setActualCash(e.target.value)}
                className="w-full px-4 py-3 text-xl font-bold tabular-nums border border-slate-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            {liveDiff !== null && (
              <div
                className={`rounded-2xl px-4 py-3 flex items-center justify-between text-sm font-bold tabular-nums border ${
                  liveDiff === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : liveDiff > 0
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {liveDiff === 0 ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : liveDiff > 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4" />
                  )}
                  {liveDiff === 0
                    ? 'Exact Cash Match'
                    : liveDiff > 0
                      ? 'Cash Surplus'
                      : 'Cash Shortage'}
                </span>
                <span>
                  {liveDiff > 0 ? '+' : ''}Rs. {liveDiff.toFixed(2)}
                </span>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 py-3 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Closing...</span>
                  </>
                ) : (
                  <span>Close Shift</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
