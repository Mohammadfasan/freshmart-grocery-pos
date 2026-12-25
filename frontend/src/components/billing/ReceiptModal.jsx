import { useState } from 'react';
import { CheckCircle2, Printer, X, AlertTriangle, MessageCircle } from 'lucide-react';

function formatSriLankanPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '94' + digits.slice(1);
  } else if (digits.length === 9) {
    digits = '94' + digits;
  }
  return digits;
}

export default function ReceiptModal({ receipt, onClose }) {
  const [paperWidth, setPaperWidth] = useState('80mm');
  const [waPhone, setWaPhone] = useState(() => receipt?.customer?.phone || '');

  if (!receipt) return null;

  const {
    bill,
    items = [],
    alerts_triggered = [],
    customer = null,
    loyalty_points_earned = 0,
    credit_added = 0,
    cashierName = 'Cashier',
    cashTendered = 0,
    changeDue = 0,
    splitDetails = null,
  } = receipt;

  const itemDiscountsTotal = items.reduce(
    (sum, item) => sum + Number(item.item_discount || 0),
    0
  );

  function handleWhatsAppShare() {
    const lines = [
      '*FreshMart Supermarket*',
      `Bill: ${bill.bill_number}`,
      `Date: ${new Date(bill.created_at || Date.now()).toLocaleString()}`,
      ...(customer ? [`Customer: ${customer.name}`] : []),
      '------------------------',
      ...items.map((item) => {
        const discPart =
          Number(item.item_discount) > 0
            ? ` (Disc -Rs.${Number(item.item_discount).toFixed(2)})`
            : '';
        return `• ${item.product_name} x${Number(item.quantity)} = Rs. ${Number(
          item.line_total
        ).toFixed(2)}${discPart}`;
      }),
      '------------------------',
      `Subtotal: Rs. ${Number(bill.subtotal).toFixed(2)}`,
      ...(itemDiscountsTotal > 0
        ? [`Item Offers: -Rs. ${itemDiscountsTotal.toFixed(2)}`]
        : []),
      ...(Number(bill.bill_discount) > 0
        ? [`Bill Discount: -Rs. ${Number(bill.bill_discount).toFixed(2)}`]
        : []),
      `*Grand Total: Rs. ${Number(bill.total_amount).toFixed(2)}*`,
      `Payment: ${String(bill.payment_mode || '').toUpperCase()}`,
      ...(bill.payment_mode === 'cash' && changeDue > 0
        ? [`Change: Rs. ${Number(changeDue).toFixed(2)}`]
        : []),
      ...(customer && loyalty_points_earned > 0
        ? [`Loyalty Points Earned: +${loyalty_points_earned} pts (Total: ${customer.loyalty_points})`]
        : []),
      '',
      'Thank you for shopping with FreshMart!',
    ];

    const cleanPhone = formatSriLankanPhone(waPhone);
    const encoded = encodeURIComponent(lines.join('\n'));
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        {/* Modal Header (hidden when printing) */}
        <div className="no-print px-5 py-4 bg-emerald-600 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-6 h-6 shrink-0" />
            <div>
              <h3 className="text-base font-bold">Payment Successful</h3>
              <p className="text-xs text-emerald-100 font-mono">{bill.bill_number}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-emerald-700/70 p-0.5 text-xs font-semibold">
              {['58mm', '80mm'].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPaperWidth(size)}
                  className={`px-2 py-1 rounded-md transition cursor-pointer ${
                    paperWidth === size
                      ? 'bg-white text-emerald-700'
                      : 'text-emerald-100 hover:text-white'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="p-1.5 rounded-lg text-emerald-100 hover:bg-emerald-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Printable Thermal Receipt Area */}
          <div
            className={`thermal-receipt-print-area ${
              paperWidth === '58mm'
                ? 'thermal-receipt-58mm max-w-[260px]'
                : 'thermal-receipt-80mm max-w-[340px]'
            } mx-auto bg-white border border-dashed border-slate-300 rounded-lg p-4 text-slate-900 font-mono text-xs space-y-3`}
          >
            {/* Store Header */}
            <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
              <p className="text-sm font-bold tracking-tight uppercase">
                FreshMart Supermarket
              </p>
              <p className="text-[11px] text-slate-500">Fresh Groceries &amp; Daily Essentials</p>
              <div className="mt-2 text-[11px] text-slate-700 space-y-0.5">
                <p>
                  Bill: <span className="font-bold">{bill.bill_number}</span>
                </p>
                <p>{new Date(bill.created_at || Date.now()).toLocaleString()}</p>
                <p>
                  Cashier: <span className="font-semibold">{cashierName}</span>
                </p>
                {customer && (
                  <p>
                    Customer: <span className="font-semibold">{customer.name}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Itemized Table */}
            <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2.5">
              <div className="flex justify-between font-bold text-[11px] uppercase text-slate-600 pb-1 border-b border-dotted border-slate-200">
                <span>Item</span>
                <span>Amount</span>
              </div>

              {items.map((item) => (
                <div key={item.id} className="space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-slate-900 break-words">
                      {item.product_name}
                    </span>
                    <span className="font-semibold tabular-nums shrink-0">
                      {Number(item.line_total).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>
                      {Number(item.quantity)} x Rs.{Number(item.unit_price).toFixed(2)}
                    </span>
                    {Number(item.item_discount) > 0 && (
                      <span>Disc -{Number(item.item_discount).toFixed(2)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>Rs. {Number(bill.subtotal).toFixed(2)}</span>
              </div>

              {itemDiscountsTotal > 0 && (
                <div className="flex justify-between">
                  <span>Item Offers</span>
                  <span>-Rs. {itemDiscountsTotal.toFixed(2)}</span>
                </div>
              )}

              {Number(bill.bill_discount) > 0 && (
                <div className="flex justify-between">
                  <span>Bill Discount</span>
                  <span>-Rs. {Number(bill.bill_discount).toFixed(2)}</span>
                </div>
              )}

              <div className="flex justify-between text-sm font-bold pt-1.5 mt-1 border-t border-dashed border-slate-300">
                <span>GRAND TOTAL</span>
                <span>Rs. {Number(bill.total_amount).toFixed(2)}</span>
              </div>
            </div>

            {/* Payment & Change */}
            <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span>Payment Mode</span>
                <span className="font-bold uppercase">{bill.payment_mode}</span>
              </div>

              {bill.payment_mode === 'cash' && cashTendered > 0 && (
                <>
                  <div className="flex justify-between">
                    <span>Cash Received</span>
                    <span>Rs. {Number(cashTendered).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Balance / Change</span>
                    <span>Rs. {Number(changeDue).toFixed(2)}</span>
                  </div>
                </>
              )}

              {splitDetails && (
                <div className="flex justify-between">
                  <span>Split</span>
                  <span>
                    Cash {splitDetails.cash.toFixed(2)} +{' '}
                    {splitDetails.secondaryMode.toUpperCase()}{' '}
                    {splitDetails.secondaryAmount.toFixed(2)}
                  </span>
                </div>
              )}

              {customer && (
                <div className="pt-1.5 mt-1.5 border-t border-dotted border-slate-200 space-y-0.5">
                  {loyalty_points_earned > 0 && (
                    <div className="flex justify-between">
                      <span>Loyalty Earned</span>
                      <span className="font-bold">
                        +{loyalty_points_earned} pts (Total: {customer.loyalty_points})
                      </span>
                    </div>
                  )}
                  {credit_added > 0 && (
                    <div className="flex justify-between">
                      <span>Added to Udhaar</span>
                      <span className="font-bold">
                        Rs. {Number(credit_added).toFixed(2)} (Bal: Rs.{' '}
                        {Number(customer.credit_balance).toFixed(2)})
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="text-center border-t border-dashed border-slate-300 pt-2.5 text-[11px] text-slate-500">
              <p className="font-semibold text-slate-700">Thank you for shopping!</p>
              <p>Please visit us again.</p>
            </div>
          </div>

          {/* Low Stock / Out of Stock Alert Notice (not printed) */}
          {alerts_triggered.length > 0 && (
            <div className="no-print rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Inventory Alert Triggered ({alerts_triggered.length})
              </div>
              {alerts_triggered.map((a, idx) => (
                <p key={idx}>
                  • {a.product_name}: <span className="font-semibold">{a.status}</span>
                  {a.sent ? ' (Email sent to Owner)' : ''}
                </p>
              ))}
            </div>
          )}

          {/* WhatsApp Bill Share (not printed) */}
          <div className="no-print rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="WhatsApp phone (e.g. 0768682019)"
                className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Share on WhatsApp</span>
              </button>
            </div>
          </div>

          {/* Action Buttons (not printed) */}
          <div className="no-print flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt ({paperWidth})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
            >
              New Bill
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
