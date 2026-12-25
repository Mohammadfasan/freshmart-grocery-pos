import { useEffect, useState } from 'react';
import {
  X,
  Upload,
  ScanBarcode,
  Loader2,
  AlertCircle,
  Image as ImageIcon,
  Tag,
} from 'lucide-react';
import api from '../../api';
import BarcodeScannerPanel from '../billing/BarcodeScannerPanel';

const UNITS = ['pcs', 'kg', 'g', 'L', 'mL'];
const DISCOUNT_TYPES = [
  { value: 'none', label: 'No Discount' },
  { value: 'percent', label: 'Percentage (%)' },
  { value: 'fixed', label: 'Fixed Amount (Rs.)' },
];

export default function ProductFormModal({
  product,
  categories = [],
  onSaved,
  onClose,
}) {
  const isEdit = Boolean(product);

  const [form, setForm] = useState({
    name: product?.name || '',
    barcode: product?.barcode || '',
    category: product?.category || '',
    unit: product?.unit || 'pcs',
    cost_price: product?.cost_price ?? '',
    selling_price: product?.selling_price ?? '',
    discount_type: product?.discount_type || 'none',
    discount_value: product?.discount_value ?? 0,
    offer_start_date: product?.offer_start_date || '',
    offer_end_date: product?.offer_end_date || '',
    expiry_date: product?.expiry_date || '',
    stock_qty: product?.stock_qty ?? 0,
    low_stock_alert: product?.low_stock_alert ?? 5,
    image_url: product?.image_url || '',
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(product?.image_url || '');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError('');
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must be 5 MB or smaller.');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (form.selling_price === '' || Number(form.selling_price) < 0) {
      setError('Valid selling price is required.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      if (form.barcode.trim()) {
        fd.append('barcode', form.barcode.trim());
      } else if (isEdit && product?.barcode) {
        fd.append('barcode', '');
      }
      fd.append('category', form.category.trim());
      fd.append('unit', form.unit);
      fd.append('cost_price', String(Number(form.cost_price) || 0));
      fd.append('selling_price', String(Number(form.selling_price)));
      fd.append('discount_type', form.discount_type);
      fd.append(
        'discount_value',
        form.discount_type === 'none' ? '0' : String(Number(form.discount_value) || 0)
      );
      fd.append(
        'offer_start_date',
        form.discount_type === 'none' ? '' : form.offer_start_date || ''
      );
      fd.append(
        'offer_end_date',
        form.discount_type === 'none' ? '' : form.offer_end_date || ''
      );
      fd.append('expiry_date', form.expiry_date || '');
      fd.append('stock_qty', String(Number(form.stock_qty) || 0));
      fd.append('low_stock_alert', String(Number(form.low_stock_alert) || 5));

      if (imageFile) {
        fd.append('image', imageFile);
      } else if (form.image_url) {
        fd.append('image_url', form.image_url);
      }

      const config = { headers: { 'Content-Type': 'multipart/form-data' } };
      const { data } = isEdit
        ? await api.put(`/products/${product.id}`, fd, config)
        : await api.post('/products', fd, config);

      onSaved(data, isEdit);
    } catch (err) {
      setError(
        err.response?.data?.error || 'Failed to save product. Please check the fields and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const costNum = Number(form.cost_price) || 0;
  const sellNum = Number(form.selling_price) || 0;
  const profitMargin = sellNum - costNum;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isEdit ? 'Edit Product' : 'Add New Product'}
            </h3>
            <p className="text-xs text-slate-500">
              {isEdit
                ? `Updating #${product.id} — ${product.name}`
                : 'Add packaged barcode items or loose/weight grocery items'}
            </p>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Image Upload (Cloudinary) */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="w-20 h-20 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Preview"
                  onError={() => setImagePreview('')}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImageIcon className="w-7 h-7 text-slate-300" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">Product Image (Cloudinary)</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Uploads directly to your <code className="text-slate-700">grocery_pos_products</code>{' '}
                folder (JPG, PNG, WebP up to 5 MB).
              </p>
              <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{imageFile ? 'Change Image' : 'Choose Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                {imageFile && (
                  <span className="text-xs text-emerald-700 font-medium truncate max-w-[200px]">
                    {imageFile.name}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Name & Barcode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="e.g. Ponni Raw Rice 5kg"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Barcode <span className="text-xs text-slate-400">(optional for loose items)</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => handleChange('barcode', e.target.value)}
                  placeholder="Scan or type barcode"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen((prev) => !prev)}
                  title="Scan barcode with webcam"
                  className={`px-3 py-2.5 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                    scannerOpen ? 'bg-sky-600' : 'bg-sky-500 hover:bg-sky-600'
                  }`}
                >
                  <ScanBarcode className="w-4 h-4" />
                  <span>Scan</span>
                </button>
              </div>
            </div>
          </div>

          {scannerOpen && (
            <BarcodeScannerPanel
              onScan={(code) => {
                handleChange('barcode', code);
                setScannerOpen(false);
              }}
              onClose={() => setScannerOpen(false)}
            />
          )}

          {/* Category, Unit & Optional Expiry Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
              <input
                type="text"
                list="pos-category-options"
                value={form.category}
                onChange={(e) => handleChange('category', e.target.value)}
                placeholder="e.g. Grains & Rice, Dairy & Eggs"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              <datalist id="pos-category-options">
                {categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Unit</label>
              <select
                value={form.unit}
                onChange={(e) => handleChange('unit', e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Expiry Date <span className="text-xs text-slate-400">(optional)</span>
              </label>
              <input
                type="date"
                value={form.expiry_date}
                onChange={(e) => handleChange('expiry_date', e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Pricing & Stock */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Cost Price (Rs.)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.cost_price}
                onChange={(e) => handleChange('cost_price', e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Selling Price <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={form.selling_price}
                onChange={(e) => handleChange('selling_price', e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Stock Qty ({form.unit})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.stock_qty}
                onChange={(e) => handleChange('stock_qty', e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Low Stock Alert
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.low_stock_alert}
                onChange={(e) => handleChange('low_stock_alert', e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          {sellNum > 0 && (
            <p className="text-xs text-slate-500 tabular-nums -mt-2">
              Unit Profit Margin:{' '}
              <span
                className={`font-semibold ${
                  profitMargin >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                Rs. {profitMargin.toFixed(2)} / {form.unit}
              </span>
            </p>
          )}

          {/* Discount & Date-Based Offer */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
              <Tag className="w-4 h-4 text-indigo-500" />
              <span>Discount &amp; Date-Based Offer</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Discount Type
                </label>
                <select
                  value={form.discount_type}
                  onChange={(e) => handleChange('discount_type', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  {DISCOUNT_TYPES.map((dt) => (
                    <option key={dt.value} value={dt.value}>
                      {dt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Discount Value {form.discount_type === 'percent' ? '(%)' : '(Rs.)'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={form.discount_type === 'none'}
                  value={form.discount_type === 'none' ? '' : form.discount_value}
                  onChange={(e) => handleChange('discount_value', e.target.value)}
                  placeholder={form.discount_type === 'none' ? 'Disabled' : '0'}
                  className="w-full px-3 py-2 text-sm font-semibold tabular-nums bg-white disabled:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Offer Start Date
                </label>
                <input
                  type="date"
                  disabled={form.discount_type === 'none'}
                  value={form.discount_type === 'none' ? '' : form.offer_start_date}
                  onChange={(e) => handleChange('offer_start_date', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Offer End Date
                </label>
                <input
                  type="date"
                  disabled={form.discount_type === 'none'}
                  value={form.discount_type === 'none' ? '' : form.offer_end_date}
                  onChange={(e) => handleChange('offer_end_date', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-xs inline-flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{isEdit ? 'Save Changes' : 'Create Product'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
