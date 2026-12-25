const express = require('express');
const db = require('../db');

const router = express.Router();

// POST /api/stock/restock
router.post('/restock', async (req, res, next) => {
  const { product_id, added_qty, cost_price, added_by = 'owner' } = req.body;

  const productId = Number(product_id);
  const qty = Number(added_qty);

  if (!Number.isInteger(productId) || !Number.isFinite(qty) || qty <= 0) {
    return res.status(400).json({ error: 'Valid product_id and added_qty > 0 are required' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const prodRes = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [
      productId,
    ]);

    if (prodRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: `Product ID ${productId} not found` });
    }

    const product = prodRes.rows[0];
    const effectiveCost =
      cost_price !== undefined && cost_price !== null && cost_price !== ''
        ? Number(cost_price)
        : Number(product.cost_price);

    const updatedProdRes = await client.query(
      `UPDATE products
       SET stock_qty = stock_qty + $1,
           cost_price = $2
       WHERE id = $3
       RETURNING *`,
      [qty, effectiveCost, productId]
    );

    const logRes = await client.query(
      `INSERT INTO stock_logs (product_id, product_name, added_qty, cost_price, added_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [productId, product.name, qty, effectiveCost, String(added_by)]
    );

    await client.query('COMMIT');

    res.json({
      message: 'Stock restocked successfully',
      product: updatedProdRes.rows[0],
      stock_log: logRes.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// GET /api/stock/logs
router.get('/logs', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const result = await db.query(
      'SELECT * FROM stock_logs ORDER BY log_date DESC, id DESC LIMIT $1',
      [limit]
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
