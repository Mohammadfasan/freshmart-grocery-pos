import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Store,
  Bell,
  LogOut,
  Plus,
  AlertTriangle,
  X,
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function Navbar({
  rightSlot = null,
  onReportsClick = null,
  lowStockItems: externalLowStock = null,
}) {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [alertsOpen, setAlertsOpen] = useState(false);
  const [fetchedLowStock, setFetchedLowStock] = useState([]);

  const lowStockItems = externalLowStock ?? fetchedLowStock;

  // Fetch low-stock items for the notification bell when not provided by Dashboard
  useEffect(() => {
    if (role !== 'owner' || externalLowStock !== null) return;
    let active = true;
    api
      .get('/products', { params: { low_stock: 'true' } })
      .then(({ data }) => {
        if (active) setFetchedLowStock(data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [role, externalLowStock, location.pathname]);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  function handleReportsNav() {
    if (location.pathname === '/dashboard' && onReportsClick) {
      onReportsClick();
    } else {
      navigate('/dashboard#bills-report');
    }
  }

  const initials = (user?.username || (role === 'owner' ? 'OW' : 'CA'))
    .slice(0, 2)
    .toUpperCase();

  const navLinkClass = ({ isActive }) =>
    `px-4 py-1.5 rounded-full text-xs sm:text-sm transition ${
      isActive
        ? 'font-semibold bg-slate-900 text-white shadow-2xs'
        : 'font-medium text-slate-600 hover:text-slate-900'
    }`;

  return (
    <header className="bg-white rounded-3xl shadow-sm border border-slate-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
      {/* Left: Grocery POS Logo + Pill Navigation Tabs */}
      <div className="flex items-center gap-5 flex-wrap">
        <Link
          to={role === 'owner' ? '/dashboard' : '/billing'}
          className="flex items-center gap-2.5"
        >
          <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
            <Store className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <span className="font-bold text-slate-900 tracking-tight block text-sm">
              Grocery POS
            </span>
            <span className="text-[11px] text-slate-500">FreshMart</span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-full">
          {role === 'owner' && (
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
          )}
          <NavLink to="/billing" className={navLinkClass}>
            Billing
          </NavLink>
          {role === 'owner' && (
            <NavLink to="/products" className={navLinkClass}>
              Products
            </NavLink>
          )}
          <NavLink to="/customers" className={navLinkClass}>
            Customers
          </NavLink>
          {role === 'owner' && (
            <button
              type="button"
              onClick={handleReportsNav}
              className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 transition cursor-pointer"
            >
              Reports
            </button>
          )}
        </nav>
      </div>

      {/* Right: Optional Page Control (e.g. Date Picker), Bell, Logout, Avatar, + New Bill */}
      <div className="flex items-center gap-2.5 flex-wrap">
        {rightSlot}

        {/* Notification Bell (Owner Low Stock Alerts) */}
        {role === 'owner' && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((prev) => !prev)}
              title="Low stock notifications"
              className="relative w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {lowStockItems.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-pink-500 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {lowStockItems.length}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    Stock Alerts ({lowStockItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {lowStockItems.length === 0 ? (
                  <p className="text-xs text-emerald-700 py-3 text-center">
                    All products are well stocked!
                  </p>
                ) : (
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {lowStockItems.slice(0, 8).map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 truncate">{p.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold tabular-nums shrink-0 ${
                            Number(p.stock_qty) <= 0
                              ? 'bg-red-50 text-red-600'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {Number(p.stock_qty)} {p.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <Link
                  to="/products"
                  onClick={() => setAlertsOpen(false)}
                  className="mt-3 block w-full text-center py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Manage &amp; Restock Products
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogout}
          title="Sign out"
          className="w-10 h-10 rounded-full bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-600 flex items-center justify-center transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>

        {/* User Avatar Badge */}
        <div
          title={`Signed in as ${user?.username || role} (${role})`}
          className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-blue-500 text-white text-xs font-bold flex items-center justify-center shadow-xs select-none"
        >
          {initials}
        </div>

        {/* + New Bill Pill Button */}
        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Bill</span>
        </button>
      </div>
    </header>
  );
}
