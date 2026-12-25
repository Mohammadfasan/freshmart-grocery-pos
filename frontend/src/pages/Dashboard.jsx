import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import {
  Wallet,
  Receipt,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Download,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  X,
  Clock,
  RotateCcw,
  CheckCircle2,
  Plus,
  Trash2,
  Banknote,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';
import ReturnItemModal from '../components/billing/ReturnItemModal';

function getLocalDateString(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCompactRs(amount) {
  const n = Number(amount) || 0;
  if (n >= 1_000_000) return `Rs. ${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `Rs. ${(n / 1_000).toFixed(1)}K`;
  return `Rs. ${n.toFixed(0)}`;
}

function formatFullRs(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function calcTrendPct(current, previous) {
  const c = Number(current) || 0;
  const p = Number(previous) || 0;
  if (p === 0) return c > 0 ? 100 : 0;
  return ((c - p) / p) * 100;
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const PAYMENT_COLORS = {
  cash: '#22C55E', // Green
  card: '#3B82F6', // Blue
  qr: '#EC4899',   // Pink
};

const PAYMENT_BADGE_CLASSES = {
  cash: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  card: 'bg-blue-50 text-blue-700 border-blue-200',
  qr: 'bg-pink-50 text-pink-700 border-pink-200',
  split: 'bg-amber-50 text-amber-700 border-amber-200',
};

export default function Dashboard() {
  const location = useLocation();
  const reportsRef = useRef(null);

  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString(0));
  const [dashboard, setDashboard] = useState(null);
  const [bills, setBills] = useState([]);
  const [expiringProducts, setExpiringProducts] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // UI interactions
  const [trendRange, setTrendRange] = useState('7d'); // '7d' | '5d'
  const [billSearch, setBillSearch] = useState('');
  const [expandedBillId, setExpandedBillId] = useState(null);
  const [returnBill, setReturnBill] = useState(null);
  const [toast, setToast] = useState(null);

  // Add Expense Modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Electricity');
  const [expAmount, setExpAmount] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchReport = useCallback(async (dateStr) => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, billsRes, expiringRes, expensesRes] = await Promise.all([
        api.get('/dashboard/summary', { params: { date: dateStr } }),
        api.get('/bills', { params: { date: dateStr } }),
        api.get('/products/expiring', { params: { days: 15 } }),
        api.get('/expenses', { params: { date: dateStr } }),
      ]);
      setDashboard(summaryRes.data);
      setBills(billsRes.data);
      setExpiringProducts(expiringRes.data || []);
      setExpenses(expensesRes.data || []);
      setExpandedBillId(null);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Failed to load dashboard report. Make sure the backend server is running.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport(selectedDate);
  }, [selectedDate, fetchReport]);

  // Smooth scroll to Bills Report when navigated with #bills-report
  useEffect(() => {
    if (location.hash === '#bills-report') {
      setTimeout(() => {
        reportsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, [location.hash]);

  const summary = dashboard?.summary || {
    total_bills: 0,
    total_sales: 0,
    net_profit: 0,
    total_expenses: 0,
    true_net_profit: 0,
    total_bill_discounts: 0,
    low_stock_count: 0,
    out_of_stock_count: 0,
    total_products: 0,
    in_stock_products: 0,
  };

  const prev = dashboard?.previous_day || {
    total_bills: 0,
    total_sales: 0,
    net_profit: 0,
  };

  const salesTrend = calcTrendPct(summary.total_sales, prev.total_sales);
  const billsTrend = calcTrendPct(summary.total_bills, prev.total_bills);
  const trueNetProfit =
    summary.true_net_profit !== undefined
      ? summary.true_net_profit
      : Number(summary.net_profit || 0) - Number(summary.total_expenses || 0);
  const profitMarginPct =
    summary.total_sales > 0 ? (trueNetProfit / summary.total_sales) * 100 : 0;

  async function handleAddExpense(e) {
    e.preventDefault();
    setExpenseError('');
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) {
      setExpenseError('Enter a valid expense title and amount > 0.');
      return;
    }

    setSavingExpense(true);
    try {
      await api.post('/expenses', {
        title: expTitle.trim(),
        category: expCategory,
        amount: amt,
        expense_date: selectedDate,
      });
      setExpenseModalOpen(false);
      setExpTitle('');
      setExpAmount('');
      setToast(`Logged expense "${expTitle.trim()}" (Rs. ${amt.toFixed(2)}).`);
      fetchReport(selectedDate);
    } catch (err) {
      setExpenseError(err.response?.data?.error || 'Could not save expense.');
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(expenseId) {
    try {
      await api.delete(`/expenses/${expenseId}`);
      setToast('Expense removed.');
      fetchReport(selectedDate);
    } catch {
      // Ignore
    }
  }

  // 1. Category Sales data (7-day stacked rounded bars)
  const categoryData = useMemo(() => {
    const raw = dashboard?.category_sales || [];
    return trendRange === '5d' ? raw.slice(-5) : raw;
  }, [dashboard, trendRange]);

  const categorySummaryPct = useMemo(() => {
    const totals = categoryData.reduce(
      (acc, d) => {
        acc.Groceries += d.Groceries || 0;
        acc.Dairy += d.Dairy || 0;
        acc.Fresh += d.Fresh || 0;
        return acc;
      },
      { Groceries: 0, Dairy: 0, Fresh: 0 }
    );
    const grand = totals.Groceries + totals.Dairy + totals.Fresh;
    if (grand === 0) {
      const inStockPct =
        summary.total_products > 0
          ? Math.round((summary.in_stock_products / summary.total_products) * 100)
          : 0;
      return { pct: inStockPct, label: 'In Stock' };
    }
    const groceriesShare = Math.round((totals.Groceries / grand) * 100);
    return { pct: groceriesShare, label: 'Groceries' };
  }, [categoryData, summary.in_stock_products, summary.total_products]);

  // 2. Payment Modes Donut + Progress Bars (Cash, Card, QR/UPI)
  const paymentModes = useMemo(() => {
    const raw = dashboard?.payment_breakdown || [];
    const byMode = { cash: 0, card: 0, qr: 0 };
    for (const r of raw) {
      const m = String(r.payment_mode || '').toLowerCase();
      if (m === 'cash') byMode.cash += Number(r.total_amount || 0);
      else if (m === 'card') byMode.card += Number(r.total_amount || 0);
      else byMode.qr += Number(r.total_amount || 0); // qr / upi / split secondary
    }

    const total = byMode.cash + byMode.card + byMode.qr;
    const rows = [
      {
        key: 'cash',
        name: 'Cash',
        value: byMode.cash,
        color: PAYMENT_COLORS.cash,
        pct: total > 0 ? Math.round((byMode.cash / total) * 100) : 0,
      },
      {
        key: 'card',
        name: 'Card',
        value: byMode.card,
        color: PAYMENT_COLORS.card,
        pct: total > 0 ? Math.round((byMode.card / total) * 100) : 0,
      },
      {
        key: 'qr',
        name: 'QR / UPI',
        value: byMode.qr,
        color: PAYMENT_COLORS.qr,
        pct: total > 0 ? Math.round((byMode.qr / total) * 100) : 0,
      },
    ];

    const chartSlices =
      total > 0
        ? rows.filter((r) => r.value > 0)
        : [{ key: 'empty', name: 'No Sales', value: 1, color: '#E2E8F0', pct: 0 }];

    return { rows, chartSlices, total };
  }, [dashboard]);

  // 3. Weekly Sales Trend (Dual Smooth Line Chart)
  const weeklyData = useMemo(() => {
    const raw = dashboard?.weekly_trend || [];
    return trendRange === '5d' ? raw.slice(-5) : raw;
  }, [dashboard, trendRange]);

  const weeklyTotals = useMemo(() => {
    const sales = weeklyData.reduce((s, d) => s + (d.sales || 0), 0);
    const profit = weeklyData.reduce((s, d) => s + (d.profit || 0), 0);
    const margin = sales > 0 ? (profit / sales) * 100 : 0;
    return { sales, profit, margin };
  }, [weeklyData]);

  // Filtered Bills History Table
  const filteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    if (!q) return bills;
    return bills.filter((b) => {
      const matchBill = (b.bill_number || '').toLowerCase().includes(q);
      const matchCashier = (b.cashier_username || '').toLowerCase().includes(q);
      const matchMode = (b.payment_mode || '').toLowerCase().includes(q);
      const matchItem = (b.items || []).some((i) =>
        (i.product_name || '').toLowerCase().includes(q)
      );
      return matchBill || matchCashier || matchMode || matchItem;
    });
  }, [bills, billSearch]);

  function handleExportCsv() {
    if (filteredBills.length === 0) return;
    const headers = [
      'Bill Number',
      'Date',
      'Time',
      'Cashier',
      'Payment Mode',
      'Items Count',
      'Items Summary',
      'Subtotal (Rs)',
      'Bill Discount (Rs)',
      'Total Amount (Rs)',
      'Net Profit (Rs)',
    ];
    const rows = filteredBills.map((b) => {
      const created = b.created_at ? new Date(b.created_at) : null;
      const itemsSummary = (b.items || [])
        .map((i) => `${i.product_name} x${Number(i.quantity)}`)
        .join('; ');
      return [
        b.bill_number,
        selectedDate,
        created ? created.toLocaleTimeString() : '',
        b.cashier_username || `Staff #${b.cashier_id ?? 'N/A'}`,
        String(b.payment_mode || '').toUpperCase(),
        (b.items || []).length,
        itemsSummary,
        Number(b.subtotal || 0).toFixed(2),
        Number(b.bill_discount || 0).toFixed(2),
        Number(b.total_amount || 0).toFixed(2),
        Number(b.total_profit || 0).toFixed(2),
      ];
    });
    const csvContent = [headers, ...rows]
      .map((row) => row.map(csvEscape).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grocery-pos-bills-${selectedDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function scrollToReports() {
    reportsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const lowStockItems = dashboard?.low_stock_items || [];

  const datePickerPill = (
    <div className="relative flex items-center bg-slate-100 rounded-full px-3.5 py-2 border border-slate-200/70">
      <Calendar className="w-4 h-4 text-slate-500 mr-2 shrink-0" />
      <input
        type="date"
        value={selectedDate}
        onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
        className="bg-transparent text-xs sm:text-sm font-semibold tabular-nums text-slate-800 focus:outline-none cursor-pointer"
      />
    </div>
  );

  return (
    <Layout
      rightSlot={datePickerPill}
      onReportsClick={scrollToReports}
      lowStockItems={lowStockItems}
    >
      {/* SUBHEADER: Store Overview + Quick Date Controls */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 px-1">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Store Overview</h1>
            <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
              Performance snapshot for <span className="font-semibold text-slate-700">{selectedDate}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate(getLocalDateString(0))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedDate === getLocalDateString(0)
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(getLocalDateString(-1))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedDate === getLocalDateString(-1)
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => fetchReport(selectedDate)}
              disabled={loading}
              title="Refresh data"
              className="p-2 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchReport(selectedDate)}
              className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* TOP ROW — 3 KPI SUMMARY BENTO CARDS */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* KPI 1: Total Sales (Vibrant Green bg-emerald-500) */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm shadow-emerald-500/25 shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Total Sales</p>
                  <p className="text-xs text-slate-400">Gross daily revenue</p>
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToReports}
                aria-label="View sales bills"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight">
                {formatFullRs(summary.total_sales)}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                    salesTrend >= 0
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-600'
                  }`}
                >
                  {salesTrend >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  {Math.abs(salesTrend).toFixed(1)}% vs yesterday
                </span>

                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold">
                  Daily
                </span>
              </div>
            </div>
          </div>

          {/* KPI 2: Total Bills (Vibrant Blue bg-blue-500) */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-sm shadow-blue-500/25 shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Total Bills</p>
                  <p className="text-xs text-slate-400">Completed checkouts</p>
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToReports}
                aria-label="View bills table"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight">
                {summary.total_bills.toLocaleString('en-US')}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                    billsTrend >= 0
                      ? 'bg-blue-50 text-blue-700'
                      : 'bg-red-50 text-red-600'
                  }`}
                >
                  {billsTrend >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  {Math.abs(billsTrend).toFixed(1)}% vs yesterday
                </span>

                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold">
                  Daily
                </span>
              </div>
            </div>
          </div>

          {/* KPI 3: True Net Profit (Vibrant Pink/Magenta bg-pink-500) */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-pink-500 text-white flex items-center justify-center shadow-sm shadow-pink-500/25 shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">True Net Profit</p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    Gross Rs. {Number(summary.net_profit || 0).toFixed(0)} − Exp Rs.{' '}
                    {Number(summary.total_expenses || 0).toFixed(0)}
                  </p>
                </div>
              </div>

              <Link
                to="/products"
                aria-label="Manage margins in products"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-600 flex items-center justify-center transition shrink-0"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>

            <div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight">
                {formatFullRs(trueNetProfit)}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums bg-pink-50 text-pink-600">
                  {profitMarginPct.toFixed(1)}% true margin
                </span>

                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold">
                  Daily
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM ROW — 3 VISUAL CHART BENTO CARDS (RECHARTS) */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* CHART 1: Category Sales (Stacked Vertical Rounded Bar Chart) */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Category Sales</h2>
                <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {categorySummaryPct.pct}%{' '}
                  <span className="text-xs font-medium text-slate-400">
                    {categorySummaryPct.label}
                  </span>
                </p>
              </div>

              <div className="flex flex-col items-end gap-1 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EC4899]" />
                  Groceries
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                  Dairy
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />
                  Fresh
                </span>
              </div>
            </div>

            <div className="h-[230px] w-full">
              {loading ? (
                <div className="h-full flex items-center justify-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryData}
                    margin={{ top: 8, right: 4, left: -22, bottom: 0 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#F1F5F9"
                    />
                    <XAxis
                      dataKey="day_label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 12, fontWeight: 500 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC', radius: 12 }}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: 'none',
                        borderRadius: '14px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#FFFFFF' }}
                      formatter={(val, name) => [`Rs. ${Number(val).toFixed(2)}`, name]}
                    />
                    <Bar
                      dataKey="Fresh"
                      stackId="cat"
                      fill="#22C55E"
                      radius={[6, 6, 6, 6]}
                    />
                    <Bar
                      dataKey="Dairy"
                      stackId="cat"
                      fill="#3B82F6"
                      radius={[6, 6, 6, 6]}
                    />
                    <Bar
                      dataKey="Groceries"
                      stackId="cat"
                      fill="#EC4899"
                      radius={[8, 8, 6, 6]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* CHART 2: Payment Modes (Donut Chart + Thin Progress Bars) */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900">Payment Modes</h2>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold tabular-nums">
                {selectedDate}
              </span>
            </div>

            {/* Donut with Center Total */}
            <div className="relative h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentModes.chartSlices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={paymentModes.total > 0 ? 4 : 0}
                    cornerRadius={8}
                    stroke="none"
                  >
                    {paymentModes.chartSlices.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  {paymentModes.total > 0 && (
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: 'none',
                        borderRadius: '14px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#FFFFFF' }}
                      formatter={(val, name) => [`Rs. ${Number(val).toFixed(2)}`, name]}
                    />
                  )}
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-bold text-slate-900 tabular-nums leading-tight">
                  {formatCompactRs(paymentModes.total)}
                </span>
                <span className="text-[11px] font-medium text-slate-400">total</span>
              </div>
            </div>

            {/* 3 Thin Horizontal Progress Bars */}
            <div className="space-y-3 mt-2">
              {paymentModes.rows.map((row) => (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      {row.name}
                    </span>
                    <span className="tabular-nums text-slate-500">
                      <strong className="text-slate-900">{row.pct}%</strong> •{' '}
                      {formatCompactRs(row.value)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, row.pct)}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CHART 3: Weekly Sales Trend (Dual Smooth Line Chart) */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Weekly Sales Trend</h2>
                <div className="flex items-center gap-3 mt-1 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                    Sales
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#EC4899]" />
                    Profit
                  </span>
                </div>
              </div>

              <select
                value={trendRange}
                onChange={(e) => setTrendRange(e.target.value)}
                aria-label="Select trend range"
                className="px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200/80 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="7d">Daily (7d)</option>
                <option value="5d">Daily (5d)</option>
              </select>
            </div>

            <div className="h-[190px] w-full">
              {loading ? (
                <div className="h-full flex items-center justify-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={weeklyData}
                    margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#F1F5F9"
                    />
                    <XAxis
                      dataKey="day_label"
                      axisLine={false}
                      tickLine={false}
                      tick={(props) => {
                        const { x, y, payload } = props;
                        const entry = weeklyData[payload.index];
                        const isActive = entry?.date === selectedDate;
                        return (
                          <g transform={`translate(${x},${y + 12})`}>
                            {isActive && (
                              <rect
                                x={-18}
                                y={-11}
                                width={36}
                                height={18}
                                rx={9}
                                fill="#0F172A"
                              />
                            )}
                            <text
                              x={0}
                              y={2}
                              textAnchor="middle"
                              fill={isActive ? '#FFFFFF' : '#64748B'}
                              fontSize={11}
                              fontWeight={isActive ? 700 : 500}
                            >
                              {payload.value}
                            </text>
                          </g>
                        );
                      }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: 'none',
                        borderRadius: '14px',
                        color: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#FFFFFF' }}
                      formatter={(val, name) => [
                        `Rs. ${Number(val).toFixed(2)}`,
                        name === 'sales' ? 'Sales' : 'Profit',
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="sales"
                      stroke="#3B82F6"
                      strokeWidth={3}
                      dot={{ r: 3, fill: '#3B82F6', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#3B82F6', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="profit"
                      stroke="#EC4899"
                      strokeWidth={3}
                      dot={{ r: 3, fill: '#EC4899', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#EC4899', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Bottom Summary Numbers */}
            <div className="grid grid-cols-2 gap-3 pt-3 mt-2 border-t border-slate-100">
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  {trendRange === '5d' ? '5-Day' : '7-Day'} Total Sales
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {formatCompactRs(weeklyTotals.sales)}
                  </span>
                  <span className="inline-flex items-center text-[11px] font-semibold text-blue-600">
                    <ArrowUpRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  {trendRange === '5d' ? '5-Day' : '7-Day'} Net Profit
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {formatCompactRs(weeklyTotals.profit)}
                  </span>
                  <span className="inline-flex items-center text-[11px] font-semibold text-pink-600 tabular-nums">
                    <ArrowUpRight className="w-3 h-3" />
                    {weeklyTotals.margin.toFixed(0)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* EXPIRING SOON ALERT CARD (Next 15 Days & Expired) */}
        <section className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Expiring Soon Alerts (Next 15 Days)
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {expiringProducts.length} product{expiringProducts.length === 1 ? '' : 's'} expiring soon or expired
                </p>
              </div>
            </div>

            <Link
              to="/products"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:underline self-start sm:self-auto"
            >
              <span>Manage Expiry Dates</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {expiringProducts.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-4 text-xs text-slate-500 text-center">
              No products are expiring within the next 15 days. Set optional expiry dates in{' '}
              <Link to="/products" className="font-semibold text-slate-800 underline">
                Products
              </Link>{' '}
              to enable automatic alerts.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {expiringProducts.slice(0, 9).map((p) => (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                    p.is_expired
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                      Exp: <span className="font-semibold">{p.expiry_date}</span> • Stock:{' '}
                      {Number(p.stock_qty)} {p.unit}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                      p.is_expired
                        ? 'bg-red-500 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {p.is_expired
                      ? `Expired ${Math.abs(p.days_until_expiry)}d ago`
                      : p.days_until_expiry === 0
                        ? 'Today'
                        : `${p.days_until_expiry}d left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* DAILY EXPENSES (Owner Only) */}
        <section className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daily Expenses — <span className="tabular-nums">{selectedDate}</span>
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  Total Expenses:{' '}
                  <strong className="text-slate-900">
                    Rs. {Number(summary.total_expenses || 0).toFixed(2)}
                  </strong>{' '}
                  • Deducted automatically for True Net Profit
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setExpenseError('');
                setExpenseModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-4 text-xs text-slate-500 text-center">
              No store expenses logged for {selectedDate}. Click "+ Add Expense" for Electricity, Bags, Transport, or Staff costs.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold shrink-0">
                      {exp.category}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">{exp.title}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-slate-900 tabular-nums">
                      Rs. {Number(exp.amount).toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteExpense(exp.id)}
                      title="Delete expense"
                      className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* DATE-WISE BILLS HISTORY TABLE (With Search, Return Item & CSV Export) */}
        <section
          id="bills-report"
          ref={reportsRef}
          className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Date-Wise Bills History — <span className="tabular-nums">{selectedDate}</span>
              </h2>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                Showing {filteredBills.length} of {bills.length} bill
                {bills.length === 1 ? '' : 's'}. Click any row to expand line items.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder="Search bill #, cashier, item..."
                  className="w-full sm:w-60 pl-9 pr-8 py-2 text-sm bg-slate-100 border border-transparent rounded-full text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-slate-300 focus:outline-none"
                />
                {billSearch && (
                  <button
                    type="button"
                    onClick={() => setBillSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={filteredBills.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
              <span className="text-sm">Loading bills for {selectedDate}...</span>
            </div>
          ) : filteredBills.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <Receipt className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                No bills found for {selectedDate}
              </p>
              <p className="text-xs mt-1">
                Pick another date in the top bar (e.g. 2026-12-21) or click + New Bill to create one.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">Bill #</th>
                    <th className="py-3.5 px-4">Time</th>
                    <th className="py-3.5 px-4">Cashier</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4 text-center">Items</th>
                    <th className="py-3.5 px-4 text-right">Subtotal</th>
                    <th className="py-3.5 px-4 text-right">Discount</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-right">Net Profit</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredBills.map((bill) => {
                    const isExpanded = expandedBillId === bill.id;
                    const modeKey = String(bill.payment_mode || '').toLowerCase();
                    const badgeClass =
                      PAYMENT_BADGE_CLASSES[modeKey] ||
                      'bg-slate-100 text-slate-700 border-slate-200';
                    return (
                      <Fragment key={bill.id}>
                        <tr
                          onClick={() => setExpandedBillId(isExpanded ? null : bill.id)}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              {bill.bill_number}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                            {bill.created_at
                              ? new Date(bill.created_at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                            {bill.cashier_username || `Staff #${bill.cashier_id ?? '—'}`}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase border ${badgeClass}`}
                            >
                              {bill.payment_mode}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center tabular-nums text-slate-600">
                            {(bill.items || []).length}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-slate-600 whitespace-nowrap">
                            Rs. {Number(bill.subtotal || 0).toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                            {Number(bill.bill_discount || 0) > 0
                              ? `-Rs. ${Number(bill.bill_discount).toFixed(2)}`
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                            Rs. {Number(bill.total_amount || 0).toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-pink-600 whitespace-nowrap">
                            Rs. {Number(bill.total_profit || 0).toFixed(2)}
                          </td>
                          <td
                            className="py-3.5 px-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setReturnBill(bill)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-500 text-amber-700 hover:text-white border border-amber-200 hover:border-amber-500 text-xs font-semibold transition cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Return</span>
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={10} className="px-6 py-3.5">
                              <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 space-y-3">
                                <div className="flex items-center justify-between">
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                    Line Items ({(bill.items || []).length})
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setReturnBill(bill)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:text-amber-700 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Return Item</span>
                                  </button>
                                </div>
                                <div className="divide-y divide-slate-100 text-xs">
                                  {(bill.items || []).map((item) => (
                                    <div
                                      key={item.id}
                                      className="py-1.5 flex items-center justify-between gap-3"
                                    >
                                      <span className="font-medium text-slate-800">
                                        {item.product_name}
                                      </span>
                                      <div className="flex items-center gap-4 tabular-nums text-slate-600">
                                        <span>
                                          {Number(item.quantity)} × Rs.{' '}
                                          {Number(item.unit_price).toFixed(2)}
                                        </span>
                                        {Number(item.item_discount) > 0 && (
                                          <span className="text-emerald-600">
                                            -Rs. {Number(item.item_discount).toFixed(2)}
                                          </span>
                                        )}
                                        <span className="font-semibold text-slate-900 w-20 text-right">
                                          Rs. {Number(item.line_total).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {(bill.returns || []).length > 0 && (
                                  <div className="pt-2 border-t border-slate-100">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600 mb-1">
                                      Processed Returns ({bill.returns.length})
                                    </p>
                                    <div className="space-y-1 text-xs text-amber-800">
                                      {bill.returns.map((ret) => (
                                        <div key={ret.id} className="flex justify-between tabular-nums">
                                          <span>
                                            Qty {Number(ret.qty)} returned
                                            {ret.reason ? ` — ${ret.reason}` : ''}
                                          </span>
                                          <span className="font-semibold">
                                            Refund Rs. {Number(ret.refund_amount).toFixed(2)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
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
        </section>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 text-white shadow-lg text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {returnBill && (
          <ReturnItemModal
            bill={returnBill}
            onReturned={(res, productName) => {
              setReturnBill(null);
              setToast(
                `Returned "${productName}" — Refund Rs. ${Number(res.refund_amount).toFixed(2)} & stock restored.`
              );
              fetchReport(selectedDate);
            }}
            onClose={() => setReturnBill(null)}
          />
        )}

        {/* Add Daily Expense Modal */}
        {expenseModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-md overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Add Store Expense</h3>
                  <p className="text-xs text-slate-500 tabular-nums">Date: {selectedDate}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddExpense} className="p-6 space-y-4">
                {expenseError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                    {expenseError}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {['Electricity', 'Bags', 'Transport', 'Staff', 'Maintenance', 'General'].map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setExpCategory(cat)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            expCategory === cat
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {cat}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Expense Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="e.g. Carry bags bundle / Electricity bill"
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Amount (Rs.) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-4 py-2.5 text-lg font-bold tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setExpenseModalOpen(false)}
                    className="flex-1 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingExpense}
                    className="flex-1 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {savingExpense ? 'Saving...' : 'Save Expense'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    </Layout>
  );
}
