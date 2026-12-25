import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ScanBarcode,
  ShoppingCart,
  Trash2,
  Minus,
  Plus,
  PauseCircle,
  CreditCard,
  Package,
  Scale,
  Tag,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  UserCheck,
  Vault,
} from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import BarcodeScannerPanel, {
  playBeepSound,
} from '../components/billing/BarcodeScannerPanel';
import QuantityModal from '../components/billing/QuantityModal';
import PaymentModal from '../components/billing/PaymentModal';
import ReceiptModal from '../components/billing/ReceiptModal';
import HeldBillsModal from '../components/billing/HeldBillsModal';
import ShiftModal from '../components/billing/ShiftModal';

const CATEGORY_PILLS = [
  { id: 'All', label: 'All', matches: null },
  {
    id: 'Rice & Grains',
    label: 'Rice & Grains',
    matches: ['grains & rice', 'rice & grains', 'dals & pulses', 'rice', 'grains'],
  },
  {
    id: 'Dairy',
    label: 'Dairy',
    matches: ['dairy & eggs', 'dairy'],
  },
  {
    id: 'Snacks',
    label: 'Snacks',
    matches: ['snacks & noodles', 'snacks', 'bakery', 'beverages'],
  },
  {
    id: 'Vegetables',
    label: 'Vegetables',
    matches: ['produce', 'vegetables', 'fruits'],
  },
];

const WEIGHT_UNITS = ['kg', 'g', 'L', 'mL'];
const HELD_BILLS_KEY = 'pos_held_bills';

function readHeldBills() {
  try {
    const raw = localStorage.getItem(HELD_BILLS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function getStepForUnit(unit) {
  if (unit === 'kg' || unit === 'L') return 0.25;
  if (unit === 'g' || unit === 'mL') return 50;
  return 1;
}

function computeItemDiscount(product, qty) {
  const unitPrice = Number(product.selling_price || 0);
  const gross = unitPrice * qty;
  if (!product.offer_active) return 0;
  const val = Number(product.discount_value || 0);
  if (product.discount_type === 'percent') {
    return Math.min(gross, Number(((gross * val) / 100).toFixed(2)));
  }
  if (product.discount_type === 'fixed') {
    return Math.min(gross, Number((val * qty).toFixed(2)));
  }
  return 0;
}

function ProductImage({ src, alt }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
        <Package className="w-8 h-8" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
}

export default function Billing() {
  const { user, role } = useAuth();

  // Products state
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Search, category, scanner
  const searchInputRef = useRef(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Cart & discounts
  const [cart, setCart] = useState([]);
  const [billDiscount, setBillDiscount] = useState('');

  // Customers (Credit / Loyalty)
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');

  // Shift / Cash Drawer state
  const [activeShift, setActiveShift] = useState(null);
  const [shiftBreakdown, setShiftBreakdown] = useState(null);
  const [shiftModalMode, setShiftModalMode] = useState(null); // null | 'open' | 'close'

  // Modals
  const [qtyModalProduct, setQtyModalProduct] = useState(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [submittingBill, setSubmittingBill] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [receipt, setReceipt] = useState(null);

  // Held bills
  const [heldBills, setHeldBills] = useState(() => readHeldBills());
  const [heldModalOpen, setHeldModalOpen] = useState(false);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchProducts = useCallback(async () => {
    try {
      setLoadingProducts(true);
      setLoadError('');
      const { data } = await api.get('/products');
      setProducts(data);
    } catch (err) {
      setLoadError(
        err.response?.data?.error || 'Could not load products. Make sure the backend is running.'
      );
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const fetchCustomers = useCallback(async () => {
    try {
      const { data } = await api.get('/customers');
      setCustomers(data);
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchCurrentShift = useCallback(
    async (promptIfNone = false) => {
      if (!user?.id) return;
      try {
        const { data } = await api.get('/shifts/current', {
          params: { user_id: user.id },
        });
        setActiveShift(data.shift);
        setShiftBreakdown(data.breakdown);
        if (!data.shift && promptIfNone) {
          setShiftModalMode('open');
        }
      } catch {
        // Non-blocking
      }
    },
    [user?.id]
  );

  useEffect(() => {
    fetchProducts();
    fetchCustomers();
    fetchCurrentShift(true);
  }, [fetchProducts, fetchCustomers, fetchCurrentShift]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === String(selectedCustomerId)) || null,
    [customers, selectedCustomerId]
  );

  // Persist held bills
  useEffect(() => {
    localStorage.setItem(HELD_BILLS_KEY, JSON.stringify(heldBills));
  }, [heldBills]);

  // POS Keyboard Shortcuts: F2 (search), F4 (scanner), F9 (pay), Esc (close modal/scanner)
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setScannerOpen((prev) => !prev);
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (cart.length > 0 && !paymentOpen && !receipt && !qtyModalProduct) {
          setPaymentError('');
          setPaymentOpen(true);
        }
      } else if (e.key === 'Escape') {
        if (qtyModalProduct) {
          setQtyModalProduct(null);
        } else if (paymentOpen && !submittingBill) {
          setPaymentOpen(false);
        } else if (receipt) {
          setReceipt(null);
        } else if (heldModalOpen) {
          setHeldModalOpen(false);
        } else if (scannerOpen) {
          setScannerOpen(false);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    cart.length,
    paymentOpen,
    submittingBill,
    receipt,
    qtyModalProduct,
    heldModalOpen,
    scannerOpen,
  ]);

  // Add item to cart with stock check
  const addToCart = useCallback(
    (product, addQty = 1) => {
      const stock = Number(product.stock_qty || 0);
      if (stock <= 0) {
        showToast('error', `"${product.name}" is out of stock.`);
        return;
      }

      setCart((prev) => {
        const existingIdx = prev.findIndex((item) => item.product.id === product.id);
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const nextQty = Number((existing.quantity + addQty).toFixed(3));
          if (nextQty > stock) {
            showToast('error', `Only ${stock} ${product.unit} of "${product.name}" in stock.`);
            return prev;
          }
          const copy = [...prev];
          copy[existingIdx] = { ...existing, product, quantity: nextQty };
          return copy;
        }

        if (addQty > stock) {
          showToast('error', `Only ${stock} ${product.unit} of "${product.name}" in stock.`);
          return prev;
        }
        return [...prev, { product, quantity: Number(addQty.toFixed(3)) }];
      });

      showToast('success', `Added ${addQty} ${product.unit} × ${product.name}`);
    },
    [showToast]
  );

  // Clicking a product card
  function handleProductClick(product) {
    if (Number(product.stock_qty || 0) <= 0) {
      showToast('error', `"${product.name}" is out of stock.`);
      return;
    }

    const isLooseOrWeight = WEIGHT_UNITS.includes(product.unit) || !product.barcode;
    if (isLooseOrWeight) {
      setQtyModalProduct(product);
    } else {
      addToCart(product, 1);
    }
  }

  // Barcode scan handler (Webcam or Enter in search box)
  const handleBarcodeLookup = useCallback(
    async (code) => {
      const trimmed = String(code || '').trim();
      if (!trimmed) return;
      try {
        const { data: product } = await api.get(
          `/products/barcode/${encodeURIComponent(trimmed)}`
        );
        if (Number(product.stock_qty || 0) <= 0) {
          showToast('error', `"${product.name}" is out of stock.`);
          return;
        }
        if (WEIGHT_UNITS.includes(product.unit)) {
          setQtyModalProduct(product);
        } else {
          addToCart(product, 1);
        }
      } catch (err) {
        showToast(
          'error',
          err.response?.data?.error || `Barcode "${trimmed}" not found.`
        );
      }
    },
    [addToCart, showToast]
  );

  // Support USB barcode scanner or pressing Enter on barcode in search bar
  function handleSearchKeyDown(e) {
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const query = search.trim();
      // If it looks like a barcode (digits) or exact barcode match, call barcode endpoint
      const exactMatch = products.find((p) => p.barcode && p.barcode === query);
      if (exactMatch || /^\d{6,}$/.test(query)) {
        playBeepSound();
        handleBarcodeLookup(query);
        setSearch('');
      }
    }
  }

  // Update quantity in cart
  function updateCartQty(productId, delta) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = Number((item.quantity + delta).toFixed(3));
          const maxStock = Number(item.product.stock_qty || 0);
          if (nextQty <= 0) return null;
          if (nextQty > maxStock) {
            showToast(
              'error',
              `Max stock reached (${maxStock} ${item.product.unit}) for "${item.product.name}".`
            );
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean)
    );
  }

  function removeFromCart(productId) {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  // Filtered products
  const filteredProducts = useMemo(() => {
    const activePill = CATEGORY_PILLS.find((c) => c.id === selectedCategory);
    const q = search.trim().toLowerCase();

    return products.filter((p) => {
      if (activePill && activePill.matches) {
        const cat = (p.category || '').toLowerCase();
        const matched = activePill.matches.some((m) => cat.includes(m) || m.includes(cat));
        if (!matched) return false;
      }

      if (q) {
        const nameMatch = (p.name || '').toLowerCase().includes(q);
        const barcodeMatch = (p.barcode || '').toLowerCase().includes(q);
        const catMatch = (p.category || '').toLowerCase().includes(q);
        return nameMatch || barcodeMatch || catMatch;
      }
      return true;
    });
  }, [products, selectedCategory, search]);

  // Cart totals
  const totals = useMemo(() => {
    let subtotal = 0;
    let itemDiscountTotal = 0;

    for (const item of cart) {
      const gross = Number(item.product.selling_price || 0) * item.quantity;
      const itemDisc = computeItemDiscount(item.product, item.quantity);
      subtotal += gross;
      itemDiscountTotal += itemDisc;
    }

    const afterItemDiscounts = Math.max(0, subtotal - itemDiscountTotal);
    const billDiscNum = Math.min(afterItemDiscounts, Math.max(0, Number(billDiscount) || 0));
    const grandTotal = Math.max(0, afterItemDiscounts - billDiscNum);

    return {
      subtotal: Number(subtotal.toFixed(2)),
      itemDiscountTotal: Number(itemDiscountTotal.toFixed(2)),
      billDiscountNum: Number(billDiscNum.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  }, [cart, billDiscount]);

  // Hold / Resume Bill
  function handleHoldButton() {
    if (cart.length === 0) {
      setHeldModalOpen(true);
      return;
    }

    const newHeld = {
      id: Date.now(),
      label: `Bill #${heldBills.length + 1}`,
      createdAt: new Date().toISOString(),
      items: cart,
      billDiscount,
      total: totals.grandTotal,
    };

    setHeldBills((prev) => [newHeld, ...prev]);
    setCart([]);
    setBillDiscount('');
    showToast('success', 'Bill placed on hold.');
  }

  function handleResumeHeldBill(heldId) {
    const target = heldBills.find((h) => h.id === heldId);
    if (!target) return;

    // If current cart has items, auto-hold it first so nothing is lost
    if (cart.length > 0) {
      const currentHeld = {
        id: Date.now(),
        label: `Paused Bill`,
        createdAt: new Date().toISOString(),
        items: cart,
        billDiscount,
        total: totals.grandTotal,
      };
      setHeldBills((prev) => [currentHeld, ...prev.filter((h) => h.id !== heldId)]);
    } else {
      setHeldBills((prev) => prev.filter((h) => h.id !== heldId));
    }

    setCart(target.items);
    setBillDiscount(target.billDiscount || '');
    setHeldModalOpen(false);
    showToast('success', `Resumed ${target.label}.`);
  }

  function handleDeleteHeldBill(heldId) {
    setHeldBills((prev) => prev.filter((h) => h.id !== heldId));
  }

  // Checkout -> POST /api/bills
  async function handleConfirmPayment({
    payment_mode,
    credit_amount = 0,
    cashTendered,
    changeDue,
    splitDetails,
  }) {
    setSubmittingBill(true);
    setPaymentError('');

    try {
      const payload = {
        cashier_id: user?.id || null,
        customer_id: selectedCustomer ? selectedCustomer.id : null,
        payment_mode,
        credit_amount,
        bill_discount: totals.billDiscountNum,
        items: cart.map((item) => ({
          product_id: item.product.id,
          quantity: item.quantity,
        })),
      };

      const { data } = await api.post('/bills', payload);

      setPaymentOpen(false);
      setCart([]);
      setBillDiscount('');
      setSelectedCustomerId('');
      setReceipt({
        bill: data.bill,
        items: data.items,
        alerts_triggered: data.alerts_triggered || [],
        customer: data.customer || null,
        loyalty_points_earned: data.loyalty_points_earned || 0,
        credit_added: data.credit_added || 0,
        cashierName: user?.username || 'Cashier',
        cashTendered,
        changeDue,
        splitDetails,
      });

      // Refresh product stock levels, customer balances, and shift cash immediately
      fetchProducts();
      fetchCustomers();
      fetchCurrentShift(false);
    } catch (err) {
      setPaymentError(
        err.response?.data?.error || 'Failed to save bill. Please try again.'
      );
    } finally {
      setSubmittingBill(false);
    }
  }

  const existingQtyInCart = qtyModalProduct
    ? cart.find((c) => c.product.id === qtyModalProduct.id)?.quantity || 0
    : 0;

  return (
    <Layout fullWidth>
      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 left-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium border ${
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

      {/* Shift / Cash Drawer Status Strip */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 ${
              activeShift ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          >
            <Vault className="w-4 h-4" />
          </div>
          {activeShift ? (
            <div className="text-xs sm:text-sm">
              <span className="font-bold text-slate-900">Shift Active</span>
              <span className="text-slate-500 ml-2 tabular-nums">
                Opening: <strong>Rs. {Number(activeShift.opening_cash).toFixed(2)}</strong> •
                Expected Drawer:{' '}
                <strong className="text-emerald-700">
                  Rs. {Number(shiftBreakdown?.expected_cash ?? activeShift.opening_cash).toFixed(2)}
                </strong>
              </span>
            </div>
          ) : (
            <div className="text-xs sm:text-sm">
              <span className="font-bold text-amber-700">No Open Shift</span>
              <span className="text-slate-500 ml-2">
                Open your cash drawer shift to track expected vs actual cash.
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={async () => {
            if (activeShift) {
              await fetchCurrentShift(false);
              setShiftModalMode('close');
            } else {
              setShiftModalMode('open');
            }
          }}
          className={`px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            activeShift
              ? 'bg-slate-900 hover:bg-slate-800 text-white'
              : 'bg-emerald-500 hover:bg-emerald-600 text-white'
          }`}
        >
          {activeShift ? 'Close Shift' : 'Open Shift'}
        </button>
      </div>

      {/* 65% / 35% Split Layout */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* LEFT (65%) — Products & Scanner */}
        <section className="w-full lg:w-[65%] space-y-4">
          {/* Top Search Bar + Webcam Barcode Scanner Toggle */}
          <div className="bg-white border border-slate-100 rounded-3xl p-3.5 shadow-sm flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search product name or scan/type barcode & press Enter... (F2)"
                className="w-full pl-11 pr-16 py-2.5 text-sm bg-slate-100 border border-transparent rounded-full text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-300 focus:outline-none transition"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block absolute right-3.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 rounded-full">
                  F2
                </kbd>
              )}
            </div>

            <button
              type="button"
              onClick={() => setScannerOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white shadow-xs transition cursor-pointer shrink-0 ${
                scannerOpen
                  ? 'bg-sky-600 ring-2 ring-sky-500/30'
                  : 'bg-sky-500 hover:bg-sky-600'
              }`}
            >
              <ScanBarcode className="w-4 h-4" />
              <span>{scannerOpen ? 'Close Scanner' : 'Scan Barcode'}</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-white/20 rounded-full">
                F4
              </kbd>
            </button>
          </div>

          {/* Collapsible Webcam Barcode Scanner */}
          {scannerOpen && (
            <BarcodeScannerPanel
              onScan={handleBarcodeLookup}
              onClose={() => setScannerOpen(false)}
            />
          )}

          {/* Category Filter Pills */}
          <div className="flex items-center justify-between gap-3 flex-wrap px-1">
            <div className="flex items-center gap-2 flex-wrap">
              {CATEGORY_PILLS.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSelectedCategory(pill.id)}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    selectedCategory === pill.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white border border-slate-100 shadow-2xs text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <span className="px-3 py-1 rounded-full bg-white border border-slate-100 text-xs font-semibold text-slate-500 tabular-nums shadow-2xs">
              {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Product Grid */}
          {loadingProducts ? (
            <div className="bg-white border border-slate-100 rounded-3xl shadow-sm p-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
              <span className="text-sm">Loading supermarket products...</span>
            </div>
          ) : loadError ? (
            <div className="bg-white border border-red-200 rounded-3xl shadow-sm p-8 text-center">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-sm font-medium text-red-700">{loadError}</p>
              <button
                type="button"
                onClick={fetchProducts}
                className="mt-3 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-slate-100 rounded-3xl shadow-sm p-12 text-center text-slate-500">
              <Package className="w-8 h-8 mx-auto mb-2 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">No matching products found</p>
              <p className="text-xs mt-1">Try a different search keyword or category filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredProducts.map((product) => {
                const stock = Number(product.stock_qty || 0);
                const alertLvl = Number(product.low_stock_alert || 5);
                const isOut = stock <= 0;
                const isLow = !isOut && stock <= alertLvl;
                const stockDotColor = isOut
                  ? 'bg-red-500'
                  : isLow
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
                const isWeight = WEIGHT_UNITS.includes(product.unit);

                return (
                  <div
                    key={product.id}
                    onClick={() => handleProductClick(product)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleProductClick(product);
                      }
                    }}
                    className={`group bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden flex flex-col transition text-left ${
                      isOut
                        ? 'opacity-60 cursor-not-allowed'
                        : 'hover:border-slate-300 hover:shadow-md cursor-pointer active:scale-[0.99]'
                    }`}
                  >
                    {/* Product Image */}
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <ProductImage src={product.image_url} alt={product.name} />

                      {/* Stock Status Dot */}
                      <span
                        title={
                          isOut
                            ? 'Out of Stock'
                            : isLow
                              ? `Low Stock (${stock} ${product.unit})`
                              : `In Stock (${stock} ${product.unit})`
                        }
                        className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 border border-slate-200/80 text-[11px] font-semibold text-slate-700 tabular-nums shadow-2xs"
                      >
                        <span className={`w-2 h-2 rounded-full ${stockDotColor}`} />
                        {isOut ? 'Out' : `${stock} ${product.unit}`}
                      </span>

                      {/* Offer Badge */}
                      {product.offer_active && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold shadow-2xs">
                          <Tag className="w-3 h-3" />
                          {product.discount_type === 'percent'
                            ? `${Number(product.discount_value)}% OFF`
                            : `Rs.${Number(product.discount_value)} OFF`}
                        </span>
                      )}

                      {/* Loose/Weight Indicator */}
                      {isWeight && (
                        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-medium">
                          <Scale className="w-3 h-3" />
                          Weight ({product.unit})
                        </span>
                      )}
                    </div>

                    {/* Product Info */}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500 truncate">
                          {product.category || 'General'}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug mt-0.5">
                          {product.name}
                        </h3>
                      </div>

                      <div className="flex items-end justify-between gap-1 pt-1">
                        <div>
                          <p className="text-base font-bold text-slate-900 tabular-nums leading-none">
                            Rs. {Number(product.effective_price ?? product.selling_price).toFixed(2)}
                            <span className="text-[11px] font-normal text-slate-500 ml-0.5">
                              /{product.unit}
                            </span>
                          </p>
                          {product.offer_active && (
                            <p className="text-[11px] text-slate-400 line-through tabular-nums mt-0.5">
                              Rs. {Number(product.selling_price).toFixed(2)}
                            </p>
                          )}
                        </div>

                        {!isOut && !isWeight && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQtyModalProduct(product);
                            }}
                            title="Enter custom quantity"
                            className="px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 cursor-pointer"
                          >
                            Qty
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT (35%) — Fixed Cart Sidebar */}
        <aside className="w-full lg:w-[35%] bg-white border border-slate-100 rounded-3xl shadow-sm flex flex-col lg:sticky lg:top-6 lg:h-[calc(100vh-7.5rem)] overflow-hidden">
          {/* Cart Header */}
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Current Bill</h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {cart.length} line item{cart.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {heldBills.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHeldModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Held ({heldBills.length})</span>
                </button>
              )}

              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setBillDiscount('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-red-600 px-2 py-1.5 rounded-lg hover:bg-red-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Compact Customer Selector (Credit / Loyalty) */}
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                aria-label="Select customer"
                className="flex-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-full px-3 py-1.5 focus:outline-none focus:border-slate-400 cursor-pointer"
              >
                <option value="">Walk-in Customer (No Loyalty / Credit)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                    {Number(c.credit_balance) > 0
                      ? ` — Udhaar Rs.${Number(c.credit_balance).toFixed(0)}`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
            {selectedCustomer && (
              <div className="mt-1.5 flex items-center justify-between text-[11px] px-1 tabular-nums">
                <span className="text-blue-600 font-semibold">
                  Loyalty: {selectedCustomer.loyalty_points} pts
                </span>
                <span
                  className={
                    Number(selectedCustomer.credit_balance) > 0
                      ? 'text-pink-600 font-semibold'
                      : 'text-emerald-600 font-semibold'
                  }
                >
                  Udhaar: Rs. {Number(selectedCustomer.credit_balance).toFixed(2)}
                </span>
              </div>
            )}
          </div>

          {/* Scrollable Cart Items */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4">
            {cart.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center py-10 px-4">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                  <ShoppingCart className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-slate-700">Cart is empty</p>
                <p className="text-xs text-slate-500 mt-1 max-w-[220px]">
                  Scan a barcode or click any product on the left to start billing.
                </p>
              </div>
            ) : (
              cart.map(({ product, quantity }) => {
                const unitPrice = Number(product.selling_price || 0);
                const gross = unitPrice * quantity;
                const itemDisc = computeItemDiscount(product, quantity);
                const lineTotal = Math.max(0, gross - itemDisc);
                const step = getStepForUnit(product.unit);

                return (
                  <div key={product.id} className="py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          {product.name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                          Rs. {unitPrice.toFixed(2)} / {product.unit}
                          {itemDisc > 0 && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                              Offer -Rs. {itemDisc.toFixed(2)}
                            </span>
                          )}
                        </p>
                      </div>

                      <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                        Rs. {lineTotal.toFixed(2)}
                      </span>
                    </div>

                    {/* 44px Tall (py-3) - / + Controls & Red Trash Icon */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, -step)}
                          aria-label="Decrease quantity"
                          className="py-3 px-3.5 min-h-[44px] text-slate-700 hover:bg-slate-200 active:bg-slate-300 transition cursor-pointer flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQtyModalProduct(product)}
                          title="Click to add more quantity"
                          className="px-3.5 py-3 min-h-[44px] min-w-[68px] text-center text-sm font-bold text-slate-900 bg-white tabular-nums border-x border-slate-200 cursor-pointer"
                        >
                          {quantity} {product.unit}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, step)}
                          aria-label="Increase quantity"
                          className="py-3 px-3.5 min-h-[44px] text-slate-700 hover:bg-slate-200 active:bg-slate-300 transition cursor-pointer flex items-center justify-center"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(product.id)}
                        aria-label="Remove item"
                        className="py-3 px-3 min-h-[44px] rounded-lg text-red-500 hover:bg-red-50 hover:text-red-600 transition cursor-pointer flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Summary & Bottom Action Buttons */}
          <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-3 shrink-0">
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  Rs. {totals.subtotal.toFixed(2)}
                </span>
              </div>

              {totals.itemDiscountTotal > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5" />
                    Auto Offers / Item Discounts
                  </span>
                  <span className="font-semibold tabular-nums">
                    -Rs. {totals.itemDiscountTotal.toFixed(2)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 text-slate-600">
                <label htmlFor="bill-discount" className="text-sm">
                  Bill Discount (Rs.)
                </label>
                <input
                  id="bill-discount"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={billDiscount}
                  onChange={(e) => setBillDiscount(e.target.value)}
                  className="w-28 px-2.5 py-1.5 text-right text-sm font-semibold tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">Grand Total</span>
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                Rs. {totals.grandTotal.toFixed(2)}
              </span>
            </div>

            {/* Hold + Full-Width PAY NOW */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleHoldButton}
                className="px-5 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <PauseCircle className="w-4 h-4" />
                <span>{cart.length > 0 ? 'Hold' : `Held (${heldBills.length})`}</span>
              </button>

              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  setPaymentError('');
                  setPaymentOpen(true);
                }}
                className="flex-1 py-3.5 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-base font-bold shadow-sm shadow-emerald-500/20 inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <CreditCard className="w-5 h-5" />
                <span>PAY NOW</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-white/20 rounded-full">
                  F9
                </kbd>
              </button>
            </div>
            <p className="hidden sm:block text-[11px] text-center text-slate-400">
              Shortcuts: <span className="font-semibold text-slate-500">F2</span> Search •{' '}
              <span className="font-semibold text-slate-500">F4</span> Scanner •{' '}
              <span className="font-semibold text-slate-500">F9</span> Pay •{' '}
              <span className="font-semibold text-slate-500">Esc</span> Close
            </p>
          </div>
        </aside>
      </div>

      {/* Quick Weight / Quantity Modal */}
      {qtyModalProduct && (
        <QuantityModal
          product={qtyModalProduct}
          existingQty={existingQtyInCart}
          onConfirm={(prod, qty) => {
            addToCart(prod, qty);
            setQtyModalProduct(null);
          }}
          onClose={() => setQtyModalProduct(null)}
        />
      )}

      {/* Cash / Card / QR / Split / Credit Payment Modal */}
      {paymentOpen && (
        <PaymentModal
          grandTotal={totals.grandTotal}
          itemCount={cart.length}
          selectedCustomer={selectedCustomer}
          submitting={submittingBill}
          error={paymentError}
          onConfirm={handleConfirmPayment}
          onClose={() => !submittingBill && setPaymentOpen(false)}
        />
      )}

      {/* Receipt Confirmation Modal */}
      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}

      {/* Held Bills Modal */}
      {heldModalOpen && (
        <HeldBillsModal
          heldBills={heldBills}
          onResume={handleResumeHeldBill}
          onDelete={handleDeleteHeldBill}
          onClose={() => setHeldModalOpen(false)}
        />
      )}

      {/* Open / Close Shift Modal */}
      {shiftModalMode && (
        <ShiftModal
          mode={shiftModalMode}
          userId={user?.id}
          username={user?.username}
          role={role}
          activeShift={activeShift}
          breakdown={shiftBreakdown}
          onShiftOpened={(shift, breakdown) => {
            setActiveShift(shift);
            setShiftBreakdown(breakdown);
            setShiftModalMode(null);
            showToast('success', `Shift opened with Rs. ${Number(shift.opening_cash).toFixed(2)} float.`);
          }}
          onShiftClosed={() => {
            setActiveShift(null);
            setShiftBreakdown(null);
          }}
          onClose={() => setShiftModalMode(null)}
        />
      )}
    </Layout>
  );
}
