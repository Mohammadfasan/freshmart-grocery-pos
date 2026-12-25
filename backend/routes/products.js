const express = require('express');
const db = require('../db');
const { upload, uploadToCloudinary } = require('../cloudinary');

const router = express.Router();

const ALLOWED_UNITS = ['pcs', 'kg', 'g', 'L', 'mL'];
const ALLOWED_DISCOUNT_TYPES = ['none', 'percent', 'fixed'];

function toLocalDateString(val) {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isOfferActive(product, referenceDate = toLocalDateString(new Date())) {
  const discountType = product.discount_type || 'none';
  const discountValue = Number(product.discount_value || 0);
  if (discountType === 'none' || discountValue <= 0) return false;

  const start = toLocalDateString(product.offer_start_date);
  const end = toLocalDateString(product.offer_end_date);

  if (start && referenceDate < start) return false;
  if (end && referenceDate > end) return false;
  return true;
}

function enrichProduct(product) {
  const sellingPrice = Number(product.selling_price);
  const discountValue = Number(product.discount_value || 0);
  const offerActive = isOfferActive(product);

  let effectivePrice = sellingPrice;
  if (offerActive) {
    if (product.discount_type === 'percent') {
      effectivePrice = Math.max(0, sellingPrice - (sellingPrice * discountValue) / 100);
    } else if (product.discount_type === 'fixed') {
      effectivePrice = Math.max(0, sellingPrice - discountValue);
    }
  }

  return {
    ...product,
    offer_start_date: toLocalDateString(product.offer_start_date),
    offer_end_date: toLocalDateString(product.offer_end_date),
    expiry_date: toLocalDateString(product.expiry_date),
    offer_active: offerActive,
    effective_price: Number(effectivePrice.toFixed(2)),
  };
}

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const { search, category, low_stock, unit } = req.query;
    const conditions = [];
    const params = [];

    if (search) {
      params.push(`%${search.trim()}%`);
      conditions.push(`(name ILIKE $${params.length} OR barcode ILIKE $${params.length})`);
    }
    if (category) {
      params.push(category.trim());
      conditions.push(`category = $${params.length}`);
    }
    if (unit) {
      params.push(unit.trim());
      conditions.push(`unit = $${params.length}`);
    }
    if (low_stock === 'true') {
      conditions.push(`stock_qty <= low_stock_alert`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT * FROM products ${whereClause} ORDER BY id ASC`,
      params
    );

    res.json(result.rows.map(enrichProduct));
  } catch (err) {
    next(err);
  }
});

// GET /api/products/expiring  (Expiring within next 15 days or already expired)
router.get('/expiring', async (req, res, next) => {
  try {
    const days = Math.max(1, Math.min(365, Number(req.query.days) || 15));
    const result = await db.query(
      `SELECT
        *,
        (expiry_date - CURRENT_DATE)::int AS days_until_expiry
      FROM products
      WHERE expiry_date IS NOT NULL
        AND expiry_date <= CURRENT_DATE + ($1 * INTERVAL '1 day')
      ORDER BY expiry_date ASC, name ASC`,
      [days]
    );

    res.json(
      result.rows.map((p) => ({
        ...enrichProduct(p),
        days_until_expiry: Number(p.days_until_expiry),
        is_expired: Number(p.days_until_expiry) < 0,
      }))
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/products/barcode/:code  (Instant barcode lookup for camera scanning)
router.get('/barcode/:code', async (req, res, next) => {
  try {
    const code = req.params.code.trim();
    const result = await db.query('SELECT * FROM products WHERE barcode = $1', [code]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: `Product with barcode "${code}" not found` });
    }

    res.json(enrichProduct(result.rows[0]));
  } catch (err) {
    next(err);
  }
});

// POST /api/products
router.post('/', upload.single('image'), async (req, res, next) => {
  try {
    const {
      barcode,
      name,
      category,
      unit = 'pcs',
      cost_price = 0,
      selling_price,
      discount_type = 'none',
      discount_value = 0,
      offer_start_date,
      offer_end_date,
      expiry_date,
      stock_qty = 0,
      low_stock_alert = 5,
    } = req.body;

    let imageUrl = req.body.image_url || null;

    if (!name || selling_price === undefined || selling_price === '') {
      return res.status(400).json({ error: 'Product name and selling_price are required' });
    }

    if (!ALLOWED_UNITS.includes(unit)) {
      return res.status(400).json({ error: `Invalid unit. Allowed: ${ALLOWED_UNITS.join(', ')}` });
    }

    if (!ALLOWED_DISCOUNT_TYPES.includes(discount_type)) {
      return res
        .status(400)
        .json({ error: `Invalid discount_type. Allowed: ${ALLOWED_DISCOUNT_TYPES.join(', ')}` });
    }

    if (req.file) {
      const uploaded = await uploadToCloudinary(req.file.buffer, 'grocery_pos_products');
      imageUrl = uploaded.secure_url;
    }

    const cleanBarcode =
      typeof barcode === 'string' && barcode.trim() !== '' ? barcode.trim() : null;

    const result = await db.query(
      `INSERT INTO products (
        barcode, name, category, image_url, unit,
        cost_price, selling_price, discount_type, discount_value,
        offer_start_date, offer_end_date, expiry_date, stock_qty, low_stock_alert
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *`,
      [
        cleanBarcode,
        String(name).trim(),
        category ? String(category).trim() : null,
        imageUrl,
        unit,
        Number(cost_price),
        Number(selling_price),
        discount_type,
        Number(discount_value),
        offer_start_date || null,
        offer_end_date || null,
        expiry_date || null,
        Number(stock_qty),
        Number(low_stock_alert),
      ]
    );

    res.status(201).json(enrichProduct(result.rows[0]));
  } catch (err) {
    console.error(`${req.method} ${req.originalUrl} error:`, err);
    if (err.code === '23505') {
      if (err.constraint?.includes('barcode')) {
        return res.status(409).json({ error: 'A product with this barcode already exists' });
      }
      return res.status(409).json({
        error: `Duplicate value violates unique constraint (${err.constraint || 'unknown'})`,
      });
    }
    next(err);
  }
});

// PUT /api/products/:id
router.put('/:id', upload.single('image'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid product id' });
    }

    const existingRes = await db.query('SELECT * FROM products WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const existing = existingRes.rows[0];

    const unit = req.body.unit !== undefined ? req.body.unit : existing.unit;
    const discountType =
      req.body.discount_type !== undefined ? req.body.discount_type : existing.discount_type;

    if (!ALLOWED_UNITS.includes(unit)) {
      return res.status(400).json({ error: `Invalid unit. Allowed: ${ALLOWED_UNITS.join(', ')}` });
    }
    if (!ALLOWED_DISCOUNT_TYPES.includes(discountType)) {
      return res
        .status(400)
        .json({ error: `Invalid discount_type. Allowed: ${ALLOWED_DISCOUNT_TYPES.join(', ')}` });
    }

    let imageUrl = req.body.image_url !== undefined ? req.body.image_url : existing.image_url;
    if (req.file) {
      const uploaded = await uploadToCloudinary(req.file.buffer, 'grocery_pos_products');
      imageUrl = uploaded.secure_url;
    }

    const cleanBarcode =
      req.body.barcode !== undefined
        ? typeof req.body.barcode === 'string' && req.body.barcode.trim() !== ''
          ? req.body.barcode.trim()
          : null
        : existing.barcode;

    const result = await db.query(
      `UPDATE products SET
        barcode = $1,
        name = $2,
        category = $3,
        image_url = $4,
        unit = $5,
        cost_price = $6,
        selling_price = $7,
        discount_type = $8,
        discount_value = $9,
        offer_start_date = $10,
        offer_end_date = $11,
        expiry_date = $12,
        stock_qty = $13,
        low_stock_alert = $14
      WHERE id = $15
      RETURNING *`,
      [
        cleanBarcode,
        req.body.name !== undefined ? String(req.body.name).trim() : existing.name,
        req.body.category !== undefined ? req.body.category || null : existing.category,
        imageUrl,
        unit,
        req.body.cost_price !== undefined ? Number(req.body.cost_price) : existing.cost_price,
        req.body.selling_price !== undefined
          ? Number(req.body.selling_price)
          : existing.selling_price,
        discountType,
        req.body.discount_value !== undefined
          ? Number(req.body.discount_value)
          : existing.discount_value,
        req.body.offer_start_date !== undefined
          ? req.body.offer_start_date || null
          : existing.offer_start_date,
        req.body.offer_end_date !== undefined
          ? req.body.offer_end_date || null
          : existing.offer_end_date,
        req.body.expiry_date !== undefined
          ? req.body.expiry_date || null
          : existing.expiry_date,
        req.body.stock_qty !== undefined ? Number(req.body.stock_qty) : existing.stock_qty,
        req.body.low_stock_alert !== undefined
          ? Number(req.body.low_stock_alert)
          : existing.low_stock_alert,
        id,
      ]
    );

    res.json(enrichProduct(result.rows[0]));
  } catch (err) {
    console.error(`${req.method} ${req.originalUrl} error:`, err);
    if (err.code === '23505') {
      if (err.constraint?.includes('barcode')) {
        return res.status(409).json({ error: 'A product with this barcode already exists' });
      }
      return res.status(409).json({
        error: `Duplicate value violates unique constraint (${err.constraint || 'unknown'})`,
      });
    }
    next(err);
  }
});

// DELETE /api/products/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid product id' });
    }

    const result = await db.query('DELETE FROM products WHERE id = $1 RETURNING id, name', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({ message: 'Product deleted', product: result.rows[0] });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({
        error: 'Cannot delete product because it is referenced in existing bills or stock logs',
      });
    }
    next(err);
  }
});

module.exports = router;
module.exports.isOfferActive = isOfferActive;
module.exports.toLocalDateString = toLocalDateString;
