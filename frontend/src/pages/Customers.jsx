import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Wallet,
  Award,
  Plus,
  Search,
  Phone,
  Banknote,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  // Add Customer Modal
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newBalance, setNewBalance] = useState('');
  const [savingAdd, setSavingAdd] = useState(false);
  const [addError, setAddError] = useState('');

  // Receive Credit Payment Modal
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('cash');
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [payError, setPayError] = useState('');

  // Toast
  const [toast, setToast] = useState(null);
  const showToast = useCallback((type, message) => setToast({ type, message }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchCustomers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const { data } = await api.get('/customers');
      setCustomers(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load customers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const stats = useMemo(() => {
    let totalCredit = 0;
    let pendingCount = 0;
    let totalPoints = 0;
    for (const c of customers) {
      const bal = Number(c.credit_balance || 0);
      totalCredit += bal;
      if (bal > 0) pendingCount++;
      totalPoints += Number(c.loyalty_points || 0);
    }
    return { totalCredit, pendingCount, totalPoints, totalCustomers: customers.length };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (onlyPending && Number(c.credit_balance || 0) <= 0) return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    });
  }, [customers, search, onlyPending]);

  async function handleAddCustomer(e) {
    e.preventDefault();
    setAddError('');
    if (!newName.trim() || !newPhone.trim()) {
      setAddError('Customer name and phone number are required.');
      return;
    }

    setSavingAdd(true);
    try {
      const { data } = await api.post('/customers', {
        name: newName.trim(),
        phone: newPhone.trim(),
        credit_balance: Number(newBalance) || 0,
      });
      setAddOpen(false);
      setNewName('');
      setNewPhone('');
      setNewBalance('');
      showToast('success', `Added customer "${data.name}".`);
      fetchCustomers();
    } catch (err) {
      setAddError(err.response?.data?.error || 'Failed to add customer.');
    } finally {
      setSavingAdd(false);
    }
  }

  function openPayModal(customer) {
    setPayTarget(customer);
    setPayAmount(String(Number(customer.credit_balance || 0).toFixed(2)));
    setPayMode('cash');
    setPayNote('');
    setPayError('');
  }

  async function handlePayCredit(e) {
    e.preventDefault();
    if (!payTarget) return;
    setPayError('');

    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError('Enter a valid amount greater than 0.');
      return;
    }

    setSavingPay(true);
    try {
      const { data } = await api.post(`/customers/${payTarget.id}/pay-credit`, {
        amount: amt,
        payment_mode: payMode,
        note: payNote.trim(),
      });
      setPayTarget(null);
      showToast(
        'success',
        `Received Rs. ${amt.toFixed(2)} from ${data.customer.name}. Remaining: Rs. ${data.customer.credit_balance.toFixed(2)}`
      );
      fetchCustomers();
    } catch (err) {
      setPayError(err.response?.data?.error || 'Failed to record credit payment.');
    } finally {
      setSavingPay(false);
    }
  }

  return (
    <Layout>
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lg text-sm font-medium border ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            Customers &amp; Credit (Udhaar)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track customer credit balances, record repayments, and reward loyalty points (1 pt / Rs. 100).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setAddError('');
            setAddOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* 3 Bento KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-500">Total Pending Credit</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1">
              Rs. {stats.totalCredit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-pink-600 font-semibold mt-1.5 tabular-nums">
              {stats.pendingCount} customer{stats.pendingCount === 1 ? '' : 's'} with Udhaar
            </p>
          </div>
          <div className="w-12 h-12 rounded-full bg-pink-500 text-white flex items-center justify-center shadow-sm shadow-pink-500/25 shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-500">Registered Customers</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1">
              {stats.totalCustomers}
            </p>
            <p className="text-xs text-blue-600 font-semibold mt-1.5">
              Active store profiles
            </p>
          </div>
          <div className="w-12 h-12 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-sm shadow-blue-500/25 shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-500">Loyalty Points Issued</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1">
              {stats.totalPoints.toLocaleString('en-US')}
            </p>
            <p className="text-xs text-emerald-600 font-semibold mt-1.5">
              1 point per Rs. 100 spent
            </p>
          </div>
          <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm shadow-emerald-500/25 shrink-0">
            <Award className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer by name or phone number..."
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

        <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-full self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setOnlyPending(false)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              !onlyPending ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyPending(true)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              onlyPending ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pending Credit ({stats.pendingCount})
          </button>
        </div>
      </div>

      {/* Customer List Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
            <span className="text-sm">Loading customers...</span>
          </div>
        ) : error ? (
          <div className="p-10 text-center text-sm text-red-700">{error}</div>
        ) : filteredCustomers.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No customers found</p>
            <p className="text-xs mt-1">Click "+ Add Customer" to register your first customer.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Customer</th>
                  <th className="py-3.5 px-4">Phone</th>
                  <th className="py-3.5 px-4 text-right">Pending Credit (Udhaar)</th>
                  <th className="py-3.5 px-4 text-center">Loyalty Points</th>
                  <th className="py-3.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredCustomers.map((c) => {
                  const hasCredit = Number(c.credit_balance || 0) > 0;
                  const isExpanded = expandedId === c.id;
                  const payments = c.recent_payments || [];

                  return (
                    <Fragment key={c.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : c.id)}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-5 font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-2">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                            {c.name}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {c.phone}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                          {hasCredit ? (
                            <span className="inline-block px-3 py-1 rounded-full bg-pink-50 text-pink-700 border border-pink-200 font-bold text-xs">
                              Rs. {Number(c.credit_balance).toFixed(2)}
                            </span>
                          ) : (
                            <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs">
                              Settled (Rs. 0.00)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center tabular-nums">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                            <Award className="w-3.5 h-3.5" />
                            {c.loyalty_points} pts
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={!hasCredit}
                            onClick={() => openPayModal(c)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Receive Payment</span>
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={5} className="px-6 py-3.5">
                            <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                                Recent Credit Repayments ({payments.length})
                              </p>
                              {payments.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                  No credit repayments recorded yet.
                                </p>
                              ) : (
                                <div className="divide-y divide-slate-100 text-xs">
                                  {payments.map((p) => (
                                    <div
                                      key={p.id}
                                      className="py-1.5 flex items-center justify-between gap-3"
                                    >
                                      <div className="text-slate-600">
                                        <span className="font-semibold text-slate-800 uppercase">
                                          {p.payment_mode}
                                        </span>
                                        {p.note && <span className="ml-2 text-slate-500">• {p.note}</span>}
                                      </div>
                                      <div className="flex items-center gap-4 tabular-nums">
                                        <span className="text-slate-400">
                                          {new Date(p.created_at).toLocaleString()}
                                        </span>
                                        <span className="font-bold text-emerald-700">
                                          +Rs. {Number(p.amount).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Customer Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add New Customer</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomer} className="p-6 space-y-4">
              {addError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                  {addError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Kamal Perera"
                  className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="e.g. 0771234567"
                  className="w-full px-4 py-2.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Opening Credit Balance (Rs.) <span className="text-xs text-slate-400">(optional)</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={newBalance}
                  onChange={(e) => setNewBalance(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-4 py-2.5 text-sm font-semibold tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="flex-1 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="flex-1 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingAdd ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive Credit Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Receive Credit Payment</h3>
                <p className="text-xs text-slate-500">
                  {payTarget.name} • {payTarget.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePayCredit} className="p-6 space-y-4">
              {payError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                  {payError}
                </div>
              )}

              <div className="rounded-2xl bg-pink-50 border border-pink-100 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-pink-700">Pending Udhaar Balance</span>
                <span className="text-lg font-bold text-pink-700 tabular-nums">
                  Rs. {Number(payTarget.credit_balance).toFixed(2)}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium text-slate-700">Amount Received (Rs.)</label>
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(Number(payTarget.credit_balance).toFixed(2)))}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                  >
                    Full Balance
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  max={Number(payTarget.credit_balance)}
                  required
                  autoFocus
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-4 py-2.5 text-lg font-bold tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Payment Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['cash', 'card', 'qr'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMode(m)}
                      className={`py-2 rounded-xl text-xs font-semibold uppercase border transition cursor-pointer ${
                        payMode === m
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Note <span className="text-xs text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="e.g. Monthly settlement"
                  className="w-full px-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="flex-1 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPay}
                  className="flex-1 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingPay ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
